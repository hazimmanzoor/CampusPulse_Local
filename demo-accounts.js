const { DEPARTMENT_HEADS } = require('./admin-accounts');

const DEMO_PASSWORD = 'Campus123!';
const ORGANIZERS = [
  { name: 'Ananya Rao', email: 'ananya.rao@demo.test' },
  { name: 'Vikram Shah', email: 'vikram.shah@demo.test' },
  { name: 'Meera Kulkarni', email: 'meera.kulkarni@demo.test' },
  { name: 'Rohan Nair', email: 'rohan.nair@demo.test' },
  { name: 'Sana Khan', email: 'sana.khan@demo.test' }
];
const WORKERS = [
  { name: 'Arjun Menon', email: 'arjun.menon@demo.test', paid: 1 },
  { name: 'Kavya Iyer', email: 'kavya.iyer@demo.test', paid: 0 },
  { name: 'Dev Patel', email: 'dev.patel@demo.test', paid: 1 },
  { name: 'Isha Reddy', email: 'isha.reddy@demo.test', paid: 0 },
  { name: 'Neel Joshi', email: 'neel.joshi@demo.test', paid: 1 }
];
const STUDENTS = [
  { name: 'Aarav Sharma', email: 'aarav.sharma@demo.test' },
  { name: 'Diya Nair', email: 'diya.nair@demo.test' },
  { name: 'Kabir Mehta', email: 'kabir.mehta@demo.test' },
  { name: 'Ananya Pillai', email: 'ananya.pillai@demo.test' },
  { name: 'Rohan Verma', email: 'rohan.verma@demo.test' },
  { name: 'Sara Khan', email: 'sara.khan@demo.test' },
  { name: 'Vivaan Iyer', email: 'vivaan.iyer@demo.test' },
  { name: 'Meera Reddy', email: 'meera.reddy@demo.test' }
];

const GROUPS = [
  { role: 'organizer', accounts: ORGANIZERS },
  { role: 'worker', accounts: WORKERS },
  { role: 'student', accounts: STUDENTS }
];
const SEED_ACCOUNTS = [
  ...DEPARTMENT_HEADS.map(account => ({ ...account, role: 'admin', paid: 0, rate: 0 })),
  ...ORGANIZERS.map(account => ({ ...account, role: 'organizer', paid: 0, rate: 0 })),
  ...WORKERS.map(account => ({ ...account, role: 'worker', paid: account.paid, rate: 150 })),
  ...STUDENTS.map(account => ({ ...account, role: 'student', paid: 0, rate: 0 }))
];

// Rename only the archive's known numbered seed accounts. Student 9 and 10
// were seeded examples too; move their records onto the eight retained samples
// before removing those obsolete login rows.
function migrate(db, bcrypt) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const updateAccount = db.prepare('UPDATE users SET name=?,email=?,password=? WHERE id=?');
    for (const group of GROUPS) {
      group.accounts.forEach((account, index) => {
        const legacy = db.prepare('SELECT id FROM users WHERE role=? AND lower(email)=?')
          .get(group.role, `${group.role}${index + 1}@demo.test`);
        if (!legacy) return;

        const canonical = db.prepare('SELECT id FROM users WHERE lower(email)=?')
          .get(account.email);
        if (canonical && canonical.id !== legacy.id) return;
        updateAccount.run(account.name, account.email, bcrypt.hashSync(DEMO_PASSWORD, 10), legacy.id);
      });
    }

    const retiredStudents = db.prepare(`SELECT id,email FROM users
      WHERE role='student' AND lower(email) IN ('student9@demo.test','student10@demo.test')
      ORDER BY id`).all();
    const registrationExists = db.prepare(
      'SELECT id FROM registrations WHERE event_id=? AND user_id=?'
    );
    const moveRegistration = db.prepare('UPDATE registrations SET user_id=? WHERE id=?');
    const registrationsFor = db.prepare(
      'SELECT id,event_id FROM registrations WHERE user_id=? ORDER BY id'
    );
    const canonicalStudentIds = db.prepare(`SELECT id FROM users WHERE role='student'
      AND lower(email) LIKE '%@demo.test' ORDER BY id LIMIT 8`).all().map(row => row.id);

    for (const oldStudent of retiredStudents) {
      const destination = oldStudent.email.toLowerCase() === 'student9@demo.test'
        ? canonicalStudentIds[6] : canonicalStudentIds[7];
      for (const registration of registrationsFor.all(oldStudent.id)) {
        const available = canonicalStudentIds.find(id =>
          !registrationExists.get(registration.event_id, id)
        );
        if (available === undefined) {
          throw new Error(`Could not preserve ticket ${registration.id} while retiring a sample student`);
        }
        moveRegistration.run(available, registration.id);
      }

      const tables = db.prepare(`SELECT name FROM sqlite_master
        WHERE type='table' AND name NOT LIKE 'sqlite_%'`).all();
      for (const { name } of tables) {
        const hasUserId = db.prepare(`PRAGMA table_info("${name.replaceAll('"', '""')}")`)
          .all().some(column => column.name === 'user_id');
        if (!hasUserId || name === 'registrations') continue;
        const table = `"${name.replaceAll('"', '""')}"`;
        db.prepare(`UPDATE ${table} SET user_id=? WHERE user_id=?`).run(destination, oldStudent.id);
      }
      db.prepare('DELETE FROM users WHERE id=?').run(oldStudent.id);
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

module.exports = { DEMO_PASSWORD, ORGANIZERS, WORKERS, STUDENTS, SEED_ACCOUNTS, migrate };
