const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');

const app = express();
const PORT = 2000;

// ── Middleware ─────────────────────────
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ── MySQL Connection ───────────────────
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'food_sharing_db'
});

// IMPORTANT: DO NOT crash server if DB fails
db.connect((err) => {
    if (err) {
        console.error('❌ MySQL connection failed:', err.message);
        console.error('⚠ Server will still run but DB routes will fail');
    } else {
        console.log('✅ MySQL Connected');
    }
});

// ── Helper ──────────────────────────────
function formatDateTime(datetimeLocal) {
    if (!datetimeLocal) return null;
    return datetimeLocal.replace('T', ' ') + ':00';
}

// ── Root ────────────────────────────────
app.get('/', (req, res) => {
    res.send('🚀 Server is running on port ' + PORT);
});

// ── LOGIN ───────────────────────────────
app.post('/api/login', async (req, res) => {
    const { username, password, role } = req.body;

    if (!username || !password || !role) {
        return res.status(400).json({
            success: false,
            message: 'Missing fields'
        });
    }

    try {
        const [users] = await db.promise().query(
            'SELECT * FROM users WHERE username = ? AND role = ?',
            [username, role]
        );

        if (users.length === 0) {
            return res.json({ success: false, message: 'User not found' });
        }

        const user = users[0];

        if (user.password !== password) {
            return res.json({ success: false, message: 'Wrong password' });
        }

        res.json({
            success: true,
            fullName: user.full_name,
            role: user.role,
            redirectTo: `/view/${user.role}-dashboard.html`
        });

    } catch (err) {
        console.error('Login error:', err.message);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// ── ADD DONATION ────────────────────────
app.post('/api/donations', async (req, res) => {
    const { donor_name, food_name, quantity, donation_time, location, description } = req.body;

    if (!donor_name || !food_name || !quantity || !donation_time || !location) {
        return res.status(400).json({
            success: false,
            message: 'Required fields missing'
        });
    }

    try {
        const sql = `
            INSERT INTO donations
            (donor_name, food_name, quantity, donation_time, location, description, status)
            VALUES (?, ?, ?, ?, ?, ?, 'available')
        `;

        const [result] = await db.promise().query(sql, [
            donor_name,
            food_name,
            quantity,
            formatDateTime(donation_time),
            location,
            description || ''
        ]);

        res.json({
            success: true,
            message: 'Donation added successfully',
            id: result.insertId
        });

    } catch (err) {
        console.error('Donation error:', err.message);
        res.status(500).json({
            success: false,
            message: 'DB Error: ' + err.message
        });
    }
});

// ── GET ALL DONATIONS ───────────────────
app.get('/api/donations', async (req, res) => {
    try {
        const [rows] = await db.promise().query(
            'SELECT * FROM donations ORDER BY id DESC'
        );

        res.json({ success: true, donations: rows });

    } catch (err) {
        console.error(err.message);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// ── GET MY DONATIONS ────────────────────
app.get('/api/donations/my/:name', async (req, res) => {
    try {
        const [rows] = await db.promise().query(
            'SELECT * FROM donations WHERE donor_name = ? ORDER BY id DESC',
            [req.params.name]
        );

        res.json({ success: true, donations: rows });

    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// ── DELETE DONATION ─────────────────────
app.delete('/api/donations/:id', async (req, res) => {
    try {
        await db.promise().query(
            'DELETE FROM donations WHERE id = ?',
            [req.params.id]
        );

        res.json({ success: true, message: 'Deleted' });

    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});



// ── ADMIN: GET ALL DONATIONS ───────────
app.get('/api/admin/donations', async (req, res) => {
    console.log("🔥 API HIT CONFIRMED");

    try {
        const [rows] = await db.promise().query(
            'SELECT * FROM donations ORDER BY id DESC'
        );

        console.log("DATA:", rows);

        res.json({ success: true, donations: rows });

    } catch (err) {
        console.error("DB ERROR:", err.message);
        res.status(500).json({ success: false, message: err.message });
    }
});


app.put('/api/donations/:id/approve', async (req, res) => {
    try {
        const { id } = req.params;

        await db.promise().query(
            "UPDATE donations SET status='approved' WHERE id=?",
            [id]
        );

        res.json({ success: true, message: "Approved" });

    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, message: err.message });
    }
});

// ── ADMIN: DELETE DONATION ─────────────
app.delete('/api/donations/:id', async (req, res) => {
    try {
        await db.promise().query(
            'DELETE FROM donations WHERE id = ?',
            [req.params.id]
        );

        res.json({ success: true, message: 'Deleted by admin' });

    } catch (err) {
        console.error('Delete error:', err.message);
        res.status(500).json({ success: false });
    }
});

// ── ADMIN: GET ALL USERS ───────────────
app.get('/api/admin/users', async (req, res) => {
    try {
        const [rows] = await db.promise().query(
            'SELECT id, full_name, username, role FROM users ORDER BY id DESC'
        );

        res.json({ success: true, users: rows });

    } catch (err) {
        console.error('Users error:', err.message);
        res.status(500).json({ success: false });
    }
});

// ── STATS ───────────────────────────────
app.get('/api/stats/:name', async (req, res) => {
    try {
        const name = req.params.name;

        const [[total]] = await db.promise().query(
            'SELECT COUNT(*) as count FROM donations WHERE donor_name = ?',
            [name]
        );

        const [[available]] = await db.promise().query(
            'SELECT COUNT(*) as count FROM donations WHERE donor_name = ? AND status="available"',
            [name]
        );

        res.json({
            success: true,
            total: total.count,
            available: available.count,
            collected: total.count - available.count
        });

    } catch (err) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// ── START SERVER ────────────────────────
app.listen(PORT, () => {
    console.log(`🚀 Server running: http://localhost:${PORT}`);
});