require('dotenv').config();
const bcrypt = require('bcryptjs');
const prisma = require('../src/lib/prisma');

async function main() {
  const args = process.argv.slice(2);
  let phone = null;
  let password = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--phone' && args[i + 1]) {
      phone = args[i + 1];
    } else if (args[i] === '--password' && args[i + 1]) {
      password = args[i + 1];
    }
  }

  if (!phone || !password) {
    console.error('Usage: npm run reset-password -- --phone <phone> --password <newPassword>');
    process.exit(1);
  }

  if (password.length < 6) {
    console.error('[ERROR] Password must be at least 6 characters long.');
    process.exit(1);
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { phone: phone },
        { phone: phone.replace(/^\+91/, '') },
        { phone: `+91${phone}` }
      ]
    }
  });

  if (!user) {
    console.error(`[ERROR] User with phone "${phone}" not found in database.`);
    process.exit(1);
  }

  const password_hash = await bcrypt.hash(password, 12);

  await prisma.user.update({
    where: { id: user.id },
    data: { password_hash }
  });

  console.log(`\n========================================`);
  console.log(`✅ Password Reset Successfully!`);
  console.log(`User Name: ${user.name}`);
  console.log(`Phone:     ${user.phone}`);
  console.log(`Role:      ${user.role}`);
  console.log(`========================================\n`);

  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error('[reset-password:error]', e);
  await prisma.$disconnect();
  process.exit(1);
});
