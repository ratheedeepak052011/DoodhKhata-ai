export interface FlutterSourceFile {
  path: string;
  title: string;
  description: string;
  language: string;
  code: string;
}

export const FLUTTER_FOLDER_TREE = `doodhkhata_ai/
├── pubspec.yaml
├── android/
│   └── app/src/main/AndroidManifest.xml
└── lib/
    ├── main.dart
    ├── models/
    │   ├── customer.dart
    │   ├── daily_entry.dart
    │   └── payment_record.dart
    ├── db/
    │   └── database_helper.dart
    ├── services/
    │   ├── firestore_sync_service.dart
    │   ├── gemini_ai_service.dart
    │   └── pdf_bill_service.dart
    └── screens/
        ├── daily_entry_screen.dart
        ├── customer_calendar_screen.dart
        ├── auto_bill_screen.dart
        ├── earnings_insights_screen.dart
        └── admin_account_screen.dart`;

export const FLUTTER_FILES: FlutterSourceFile[] = [
  {
    path: "pubspec.yaml",
    title: "pubspec.yaml",
    description: "SQLite, Firebase Firestore, WhatsApp url_launcher, PDF receipt, and Gemini AI dependencies.",
    language: "yaml",
    code: `name: doodhkhata_ai
description: Offline-first dairy ledger & AI assistant for Indian milkmen (dudhiyas).
publish_to: 'none'
version: 1.0.0+1

environment:
  sdk: '>=3.4.0 <4.0.0'

dependencies:
  flutter:
    sdk: flutter
  sqflite: ^2.3.3+1
  path: ^1.9.0
  firebase_core: ^3.6.0
  cloud_firestore: ^5.4.4
  connectivity_plus: ^6.0.5
  url_launcher: ^6.3.1
  pdf: ^3.11.1
  printing: ^5.13.4
  path_provider: ^2.1.4
  share_plus: ^10.1.2
  google_generative_ai: ^0.4.6
  intl: ^0.19.0

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^4.0.0

flutter:
  uses-material-design: true`,
  },
  {
    path: "lib/db/database_helper.dart",
    title: "SQLite Schema & Offline DB Helper",
    description: "100% offline SQLite tables for customers, daily_entries, payments, and sync_queue.",
    language: "dart",
    code: `import 'package:path/path.dart';
import 'package:sqflite/sqflite.dart';

class DatabaseHelper {
  static final DatabaseHelper instance = DatabaseHelper._init();
  static Database? _database;

  DatabaseHelper._init();

  Future<Database> get database async {
    if (_database != null) return _database!;
    _database = await _initDB('doodhkhata_ai.db');
    return _database!;
  }

  Future<Database> _initDB(String filePath) async {
    final dbPath = await getDatabasesPath();
    final path = join(dbPath, filePath);
    return await openDatabase(path, version: 1, onCreate: _createDB);
  }

  Future<void> _createDB(Database db, int version) async {
    await db.execute('''
      CREATE TABLE customers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        rate_per_liter REAL NOT NULL,
        default_morning_qty REAL NOT NULL DEFAULT 1.0,
        default_evening_qty REAL NOT NULL DEFAULT 0.0,
        status TEXT NOT NULL DEFAULT 'active', -- active | paused | closed
        previous_balance REAL NOT NULL DEFAULT 0.0,
        closed_at_date TEXT,
        created_at TEXT NOT NULL
      )
    ''');

    await db.execute('''
      CREATE TABLE daily_entries (
        id TEXT PRIMARY KEY,
        customer_id TEXT NOT NULL,
        entry_date TEXT NOT NULL, -- YYYY-MM-DD
        morning_qty REAL NOT NULL DEFAULT 0.0,
        evening_qty REAL NOT NULL DEFAULT 0.0,
        updated_at TEXT NOT NULL,
        is_synced INTEGER NOT NULL DEFAULT 0,
        UNIQUE(customer_id, entry_date),
        FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE
      )
    ''');

    await db.execute('''
      CREATE TABLE payments (
        id TEXT PRIMARY KEY,
        customer_id TEXT NOT NULL,
        amount REAL NOT NULL,
        payment_date TEXT NOT NULL,
        month_key TEXT NOT NULL, -- YYYY-MM
        note TEXT,
        is_synced INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE
      )
    ''');
  }

  Future<void> upsertDailyEntry({
    required String customerId,
    required String date,
    required double morningQty,
    required double eveningQty,
  }) async {
    final db = await database;
    final id = '\${customerId}_\$date';
    await db.insert(
      'daily_entries',
      {
        'id': id,
        'customer_id': customerId,
        'entry_date': date,
        'morning_qty': morningQty,
        'evening_qty': eveningQty,
        'updated_at': DateTime.now().toIso8601String(),
        'is_synced': 0,
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<double> getTodayTotalLiters(String date) async {
    final db = await database;
    final res = await db.rawQuery(
      'SELECT SUM(morning_qty + evening_qty) as total FROM daily_entries WHERE entry_date = ?',
      [date],
    );
    return (res.first['total'] as num?)?.toDouble() ?? 0.0;
  }

  Future<Map<String, dynamic>> closeCustomerMidMonth(String customerId, String todayDate) async {
    final db = await database;
    final monthPrefix = todayDate.substring(0, 7);
    final custRows = await db.query('customers', where: 'id = ?', whereArgs: [customerId]);
    final customer = custRows.first;
    final rate = (customer['rate_per_liter'] as num).toDouble();
    final prevBal = (customer['previous_balance'] as num).toDouble();

    final litersRes = await db.rawQuery(
      '''SELECT SUM(morning_qty + evening_qty) as total
         FROM daily_entries
         WHERE customer_id = ? AND entry_date LIKE ? AND entry_date <= ?''',
      [customerId, '\$monthPrefix%', todayDate],
    );
    final totalLiters = (litersRes.first['total'] as num?)?.toDouble() ?? 0.0;
    final exactBill = (totalLiters * rate) + prevBal;

    await db.update(
      'customers',
      {'status': 'closed', 'closed_at_date': todayDate},
      where: 'id = ?',
      whereArgs: [customerId],
    );

    return {'totalLiters': totalLiters, 'exactBill': exactBill};
  }
}`,
  },
  {
    path: "lib/services/firestore_sync_service.dart",
    title: "Firebase Firestore Cloud Sync Service",
    description: "Automatically backs up unsynced SQLite entries & payments to Firestore when online.",
    language: "dart",
    code: `import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import '../db/database_helper.dart';

class FirestoreSyncService {
  final FirebaseFirestore _firestore = FirebaseFirestore.instance;

  Future<int> syncPendingRecords(String milkmanUid) async {
    final connectivity = await Connectivity().checkConnectivity();
    if (connectivity.contains(ConnectivityResult.none)) {
      return 0; // Stay 100% offline seamlessly
    }

    final db = await DatabaseHelper.instance.database;
    final unsyncedEntries = await db.query('daily_entries', where: 'is_synced = 0');
    final unsyncedPayments = await db.query('payments', where: 'is_synced = 0');

    final batch = _firestore.batch();
    final userRef = _firestore.collection('milkmen').doc(milkmanUid);

    for (final entry in unsyncedEntries) {
      batch.set(
        userRef.collection('daily_entries').doc(entry['id'] as String),
        entry,
        SetOptions(merge: true),
      );
    }

    for (final payment in unsyncedPayments) {
      batch.set(
        userRef.collection('payments').doc(payment['id'] as String),
        payment,
        SetOptions(merge: true),
      );
    }

    await batch.commit();

    await db.update('daily_entries', {'is_synced': 1}, where: 'is_synced = 0');
    await db.update('payments', {'is_synced': 1}, where: 'is_synced = 0');

    return unsyncedEntries.length + unsyncedPayments.length;
  }
}`,
  },
  {
    path: "lib/screens/daily_entry_screen.dart",
    title: "Screen 1: Daily Entry + Mistake Shield",
    description: "Large high-contrast Subah/Shaam inputs, 1-tap Save, live Aaj Total banner, and 3x Mistake Shield popup.",
    language: "dart",
    code: `import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../db/database_helper.dart';

class DailyEntryScreen extends StatefulWidget {
  const DailyEntryScreen({super.key});

  @override
  State<DailyEntryScreen> createState() => _DailyEntryScreenState();
}

class _DailyEntryScreenState extends State<DailyEntryScreen> {
  final String todayISO = DateFormat('yyyy-MM-dd').format(DateTime.now());
  double todayTotal = 0.0;
  String searchQuery = '';
  List<Map<String, dynamic>> customers = [];
  final Map<String, TextEditingController> _morningCtrl = {};
  final Map<String, TextEditingController> _eveningCtrl = {};

  @override
  void initState() {
    super.initState();
    _loadTodayData();
  }

  Future<void> _loadTodayData() async {
    final db = await DatabaseHelper.instance.database;
    final rows = await db.query('customers', where: "status != 'closed'");
    final total = await DatabaseHelper.instance.getTodayTotalLiters(todayISO);

    for (final c in rows) {
      final id = c['id'] as String;
      _morningCtrl.putIfAbsent(
        id,
        () => TextEditingController(text: c['status'] == 'paused' ? '0' : '\${c['default_morning_qty']}'),
      );
      _eveningCtrl.putIfAbsent(
        id,
        () => TextEditingController(text: c['status'] == 'paused' ? '0' : '\${c['default_evening_qty']}'),
      );
    }
    setState(() {
      customers = rows;
      todayTotal = total;
    });
  }

  Future<void> _saveWithMistakeShield(Map<String, dynamic> c) async {
    final id = c['id'] as String;
    final m = double.tryParse(_morningCtrl[id]!.text) ?? 0.0;
    final e = double.tryParse(_eveningCtrl[id]!.text) ?? 0.0;
    final totalEntered = m + e;
    final usualDaily = (c['default_morning_qty'] as num).toDouble() +
        (c['default_evening_qty'] as num).toDouble();

    if (usualDaily > 0 && totalEntered > usualDaily * 3) {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Mistake Shield Alert', style: TextStyle(fontWeight: FontWeight.bold)),
          content: Text(
            'Kya aapne galti se \${totalEntered}L likh diya hai? Roz \${usualDaily}L jata hai.',
            style: const TextStyle(fontSize: 18),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Badlein')),
            ElevatedButton(
              style: ElevatedButton.styleFrom(backgroundColor: Colors.amber.shade700),
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Haan, Sahi Hai', style: TextStyle(color: Colors.white)),
            ),
          ],
        ),
      );
      if (confirmed != true) return;
    }

    await DatabaseHelper.instance.upsertDailyEntry(
      customerId: id,
      date: todayISO,
      morningQty: m,
      eveningQty: e,
    );
    await _loadTodayData();
  }

  @override
  Widget build(BuildContext context) {
    final filtered = customers.where((c) {
      final name = (c['name'] as String).toLowerCase();
      return name.contains(searchQuery.toLowerCase());
    }).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('DoodhKhata AI — Daily Entry')),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(20),
            color: const Color(0xFF1D4ED8),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(DateFormat('dd MMM yyyy').format(DateTime.now()),
                    style: const TextStyle(color: Colors.white70, fontSize: 16)),
                Text('Aaj Total: \${todayTotal.toStringAsFixed(1)} Liter',
                    style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.bold)),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(12),
            child: TextField(
              decoration: const InputDecoration(
                prefixIcon: Icon(Icons.search),
                hintText: 'Grahak ka naam ya phone khojein...',
                border: OutlineInputBorder(),
              ),
              onChanged: (v) => setState(() => searchQuery = v),
            ),
          ),
          Expanded(
            child: ListView.builder(
              itemCount: filtered.length,
              itemBuilder: (ctx, i) {
                final c = filtered[i];
                final id = c['id'] as String;
                return Card(
                  margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(c['name'], style: const TextStyle(fontSize: 19, fontWeight: FontWeight.bold)),
                        Text('\${c['phone']} · ₹\${c['rate_per_liter']}/L'),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _morningCtrl[id],
                                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                decoration: const InputDecoration(labelText: 'Subah (L)', border: OutlineInputBorder()),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: _eveningCtrl[id],
                                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                decoration: const InputDecoration(labelText: 'Shaam (L)', border: OutlineInputBorder()),
                              ),
                            ),
                            const SizedBox(width: 8),
                            SizedBox(
                              height: 54,
                              child: ElevatedButton(
                                style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF15803D)),
                                onPressed: () => _saveWithMistakeShield(c),
                                child: const Text('Save', style: TextStyle(color: Colors.white, fontSize: 16)),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}`,
  },
  {
    path: "lib/screens/customer_calendar_screen.dart",
    title: "Screen 2: Customer Profile & Calendar",
    description: "Monthly date grid with red 0L highlights, Pause (Chutti), Mid-Month Stop, and Generate Bill.",
    language: "dart",
    code: `import 'package:flutter/material.dart';
import '../db/database_helper.dart';

class CustomerCalendarScreen extends StatelessWidget {
  final Map<String, dynamic> customer;
  final Map<int, double> dayLiters; // dayOfMonth -> totalLiters
  final VoidCallback onPauseToggle;
  final VoidCallback onMidMonthStop;
  final VoidCallback onGenerateBill;

  const CustomerCalendarScreen({
    super.key,
    required this.customer,
    required this.dayLiters,
    required this.onPauseToggle,
    required this.onMidMonthStop,
    required this.onGenerateBill,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(customer['name'] as String)),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            Row(
              children: [
                Expanded(
                  child: ElevatedButton(
                    onPressed: onPauseToggle,
                    child: Text(customer['status'] == 'paused' ? 'Resume (Chalu)' : 'Pause (Chutti)'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(backgroundColor: Colors.red.shade700),
                    onPressed: onMidMonthStop,
                    child: const Text('Beech Mein Band', style: TextStyle(color: Colors.white)),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              height: 48,
              child: ElevatedButton(
                style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF1D4ED8)),
                onPressed: onGenerateBill,
                child: const Text('Generate Monthly Bill', style: TextStyle(color: Colors.white, fontSize: 16)),
              ),
            ),
            const SizedBox(height: 16),
            Expanded(
              child: GridView.builder(
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 5,
                  mainAxisSpacing: 8,
                  crossAxisSpacing: 8,
                ),
                itemCount: 31,
                itemBuilder: (ctx, idx) {
                  final day = idx + 1;
                  final qty = dayLiters[day];
                  final isZero = qty == 0.0;
                  return Container(
                    decoration: BoxDecoration(
                      color: isZero ? Colors.red.shade50 : Colors.green.shade50,
                      border: Border.all(color: isZero ? Colors.red : Colors.green.shade300),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text('\$day Dec', style: const TextStyle(fontSize: 12)),
                        Text(qty == null ? '-' : '\${qty}L',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              color: isZero ? Colors.red.shade800 : Colors.green.shade900,
                            )),
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}`,
  },
  {
    path: "lib/screens/auto_bill_screen.dart",
    title: "Screen 3: Auto-Bill & WhatsApp Share",
    description: "Exact billing formula, PDF receipt export, 1-click WhatsApp summary via url_launcher, and Jama Karein payment.",
    language: "dart",
    code: `import 'package:flutter/material.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import 'package:url_launcher/url_launcher.dart';

class AutoBillScreen extends StatelessWidget {
  final String customerName;
  final String phone;
  final double totalLiters;
  final double rate;
  final double previousBalance;
  final int daysDelivered;
  final int daysMissed;

  const AutoBillScreen({
    super.key,
    required this.customerName,
    required this.phone,
    required this.totalLiters,
    required this.rate,
    required this.previousBalance,
    required this.daysDelivered,
    required this.daysMissed,
  });

  double get grandTotal => (totalLiters * rate) + previousBalance;

  Future<void> _sendOnWhatsApp() async {
    final msg = Uri.encodeComponent(
      'Namaste \$customerName ji,\\n'
      'DoodhKhata Monthly Bill:\\n'
      'Total Doodh: \${totalLiters}L x ₹\$rate = ₹\${(totalLiters * rate).toStringAsFixed(0)}\\n'
      'Pichla Baaki: ₹\${previousBalance.toStringAsFixed(0)}\\n'
      'Kul Bill (Grand Total): ₹\${grandTotal.toStringAsFixed(0)}\\n'
      'Days Delivered: \$daysDelivered | Missed: \$daysMissed',
    );
    final url = Uri.parse('https://wa.me/91\$phone?text=\$msg');
    await launchUrl(url, mode: LaunchMode.externalApplication);
  }

  Future<void> _sharePdfReceipt() async {
    final doc = pw.Document();
    doc.addPage(
      pw.Page(
        build: (pw.Context ctx) => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.start,
          children: [
            pw.Text('DoodhKhata AI - Monthly Milk Receipt', style: pw.TextStyle(fontSize: 20, fontWeight: pw.FontWeight.bold)),
            pw.SizedBox(height: 12),
            pw.Text('Customer: \$customerName (\$phone)'),
            pw.Text('Total Liters: \${totalLiters}L @ ₹\$rate/L'),
            pw.Text('Previous Balance: ₹\$previousBalance'),
            pw.Divider(),
            pw.Text('Grand Total: ₹\${grandTotal.toStringAsFixed(0)}', style: pw.TextStyle(fontSize: 18, fontWeight: pw.FontWeight.bold)),
          ],
        ),
      ),
    );
    await Printing.sharePdf(bytes: await doc.save(), filename: 'bill_\$customerName.pdf');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Bill aur WhatsApp Share')),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Grand Total: ₹\${grandTotal.toStringAsFixed(0)}',
                style: const TextStyle(fontSize: 28, fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            Text('Days Delivered: \$daysDelivered | Days Missed: \$daysMissed'),
            const SizedBox(height: 24),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF15803D), minimumSize: const Size.fromHeight(56)),
              onPressed: _sendOnWhatsApp,
              icon: const Icon(Icons.share, color: Colors.white),
              label: const Text('WhatsApp Par Bill Bhejein', style: TextStyle(color: Colors.white, fontSize: 18)),
            ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
              onPressed: _sharePdfReceipt,
              icon: const Icon(Icons.picture_as_pdf),
              label: const Text('Download / Share PDF Receipt'),
            ),
          ],
        ),
      ),
    );
  }
}`,
  },
  {
    path: "lib/screens/earnings_insights_screen.dart",
    title: "Screen 4: Earnings & Gemini AI Insights",
    description: "Monthly totals, pending dues list, Gemini Morning Demand Forecast, and Natural Language Ledger Search.",
    language: "dart",
    code: `import 'package:google_generative_ai/google_generative_ai.dart';
import 'package:flutter/material.dart';

class GeminiAiService {
  final GenerativeModel _model;

  GeminiAiService(String apiKey)
      : _model = GenerativeModel(model: 'gemini-2.5-flash', apiKey: apiKey);

  Future<String> forecastMorningDemand(String weekdayHistoryJson) async {
    final res = await _model.generateContent([
      Content.text(
        'Analyze past 30-day dairy weekday patterns and tell the dudhiya in simple Hinglish how many liters to carry today: \$weekdayHistoryJson',
      ),
    ]);
    return res.text ?? 'Forecast unavailable';
  }

  Future<String> searchLedgerNaturalLanguage(String query, String dbJson) async {
    final res = await _model.generateContent([
      Content.text(
        'Answer using ONLY exact database figures in Hinglish. Query: "\$query". Database: \$dbJson',
      ),
    ]);
    return res.text ?? 'Koi jankari nahi mili';
  }
}`,
  },
  {
    path: "lib/screens/admin_account_screen.dart",
    title: "Screen 5: Dairy Admin Account & Staff",
    description: "Admin ID & Phone Number sign-in, Admin Name & Phone details, and bulk milk rate updates.",
    language: "dart",
    code: `import 'package:flutter/material.dart';
import '../db/database_helper.dart';

class AdminAccountScreen extends StatefulWidget {
  const AdminAccountScreen({super.key});

  @override
  State<AdminAccountScreen> createState() => _AdminAccountScreenState();
}

class _AdminAccountScreenState extends State<AdminAccountScreen> {
  bool unlocked = false;
  final TextEditingController _adminIdCtrl = TextEditingController();
  final TextEditingController _loginPhoneCtrl = TextEditingController();
  final TextEditingController _nameCtrl = TextEditingController(text: 'Dairy Admin');
  final TextEditingController _phoneCtrl = TextEditingController(text: '9811001122');

  Future<void> _applyBulkRateIncrease(double delta) async {
    final db = await DatabaseHelper.instance.database;
    await db.rawUpdate(
      "UPDATE customers SET rate_per_liter = MAX(1, rate_per_liter + ?) WHERE status = 'active'",
      [delta],
    );
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Updated active customer rates by ₹\$delta/L')),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!unlocked) {
      return Scaffold(
        appBar: AppBar(title: const Text('Admin Sign In')),
        body: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.verified_user_outlined, size: 56),
              const SizedBox(height: 16),
              TextField(
                controller: _adminIdCtrl,
                decoration: const InputDecoration(
                  labelText: 'Admin ID',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _loginPhoneCtrl,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(
                  labelText: 'Phone Number',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                height: 52,
                child: ElevatedButton(
                  onPressed: () {
                    if (_adminIdCtrl.text.trim().length >= 3 &&
                        _loginPhoneCtrl.text.trim().length >= 6) {
                      setState(() => unlocked = true);
                    }
                  },
                  child: const Text('Sign In'),
                ),
              ),
            ],
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('Admin Details'),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () => setState(() => unlocked = false),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(
            controller: _nameCtrl,
            decoration: const InputDecoration(labelText: 'Admin Name', border: OutlineInputBorder()),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _phoneCtrl,
            keyboardType: TextInputType.phone,
            decoration: const InputDecoration(labelText: 'Phone Number', border: OutlineInputBorder()),
          ),
          const SizedBox(height: 20),
          ElevatedButton(
            style: ElevatedButton.styleFrom(minimumSize: const Size.fromHeight(50)),
            onPressed: () => _applyBulkRateIncrease(2.0),
            child: const Text('Increase All Active Rates (+₹2/L)'),
          ),
        ],
      ),
    );
  }
}`,
  },
];
