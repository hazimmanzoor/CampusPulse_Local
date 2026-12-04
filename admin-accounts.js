const DEPARTMENT_HEADS = [
  { name: 'HOD CSE', email: 'hod.cse@demo.test' },
  { name: 'HOD ISE', email: 'hod.ise@demo.test' },
  { name: 'HOD Mech', email: 'hod.mech@demo.test' },
  { name: 'HOD ECE', email: 'hod.ece@demo.test' },
  { name: 'HOD Civil', email: 'hod.civil@demo.test' }
];

function migrate(db, bcrypt) {
  DEPARTMENT_HEADS.forEach((head, index) => {
    const canonical = db.prepare('SELECT id FROM users WHERE lower(email)=?').get(head.email);
    if (canonical) {
      db.prepare("UPDATE users SET name=? WHERE id=? AND role='admin'").run(head.name, canonical.id);
      return;
    }

    const legacyEmail = `admin${index + 1}@demo.test`;
    const legacy = db.prepare(`SELECT id,email,name FROM users WHERE role='admin'
      AND lower(email)=?`).get(legacyEmail);
    if (!legacy) return;

    // These are the archive's seeded demo accounts. Keep their role and user ID,
    // and give the documented local demo password to their new HOD login.
    db.prepare('UPDATE users SET name=?,email=?,password=? WHERE id=?')
      .run(head.name, head.email, bcrypt.hashSync('Campus123!', 10), legacy.id);
  });
}

module.exports = { DEPARTMENT_HEADS, migrate };
