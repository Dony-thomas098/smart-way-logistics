const path = require('path');
const args = process.argv.slice(2);
const customUrlArg = args.find(a => a.startsWith('--url='));
const targetUrl = customUrlArg ? customUrlArg.split('=')[1] : process.env.TARGET_DATABASE_URL;

if (targetUrl) {
  process.env.DATABASE_URL = targetUrl;
} else {
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
}

const prisma = require('../src/lib/prisma');

/**
 * Normalizes string for matching
 */
function norm(str) {
  return (str || '').trim().toLowerCase().replace(/[\s\.\(\)\-_]+/g, ' ');
}

/**
 * Merge rules requested by user
 */
const MERGE_RULES = [
  {
    targetName: 'Compass corporation',
    aliases: ['compass corporation', 'compass'],
    preferredDistrict: null,
  },
  {
    targetName: 'Speed A Way Pvt ltd',
    aliases: ['speed a way pvt ltd', 'speed a way pvt op', 'speed a way'],
    preferredDistrict: null,
  },
  {
    targetName: 'Popular Auto Dealers Pvt. Ltd.(TATA)',
    aliases: ['popular auto dealers pvt. ltd.(tata)', 'popular auto dealers pvt ltd (tata)', 'popular auto tata motors', 'popular auto tata'],
    preferredDistrict: null,
  },
  {
    targetName: 'Tesla Markitims(ernakulam)',
    aliases: ['tesla markitims(ernakulam)', 'tesla markitims', 'tesla'],
    preferredDistrict: 'Ernakulam',
  },
  {
    targetName: 'Oscon Industrial Supplies Pvt Ltd',
    aliases: ['oscon industrial supplies pvt ltd', 'oscon industrial supplies'],
    preferredDistrict: null,
  },
  {
    targetName: 'Murugappa Bodybuilder',
    aliases: ['murugappa bodybuilder', 'murusappa body', 'murusappa bodybuilder'],
    preferredDistrict: null,
  },
  {
    targetName: 'MK Auto Spare',
    aliases: ['mk auto spare', 'mk autos', 'mk auto spares'],
    preferredDistrict: null,
  },
  {
    targetName: 'Lexon Motors (kollam)',
    aliases: ['lexon motors (kollam)', 'lexon motors(kollam)', 'lexon motors kollam', 'lexon motors'],
    preferredDistrict: 'Kollam',
  },
  {
    targetName: 'Lexon Motors (trivandrum)',
    aliases: ['lexon motors (trivandrum)', 'lexon motors(trivandrum)', 'lexon motors trivandrum', 'lexon motors'],
    preferredDistrict: 'Trivandrum',
  },
  {
    targetName: 'Lakshmi Automobiles',
    aliases: ['lakshmi automobiles', 'lakshmi auto'],
    preferredDistrict: null,
  },
  {
    targetName: 'Hembel Marketing',
    aliases: ['hembel marketing'],
    preferredDistrict: null,
  },
  {
    targetName: 'Focus Motors(kollam)',
    aliases: ['focus motors(kollam)', 'focus motors (kollam)', 'focus motors kollam', 'focus motors'],
    preferredDistrict: 'Kollam',
  },
  {
    targetName: 'Focus Motors(trivandrum)',
    aliases: ['focus motors(trivandrum)', 'focus motors (trivandrum)', 'focus motors trivandrum', 'focus motors'],
    preferredDistrict: 'Trivandrum',
  },
  {
    targetName: 'Crown Auto Agencies',
    aliases: ['crown auto agencies', 'crown agencies'],
    preferredDistrict: null,
  },
  {
    targetName: 'Bright Automobiles(trivandrum)',
    aliases: ['bright automobiles(rivandrum)', 'bright automobiles (rivandrum)', 'bright automobiles(trivandrum)', 'bright automobiles (trivandrum)', 'bright automobiles'],
    preferredDistrict: 'Trivandrum',
  }
];

async function mergeRule(rule, allCompanies) {
  const normalizedAliases = rule.aliases.map(norm);
  let matched = allCompanies.filter(c => normalizedAliases.includes(norm(c.name)));

  if (rule.preferredDistrict) {
    matched = matched.filter(c => !c.district || norm(c.district) === norm(rule.preferredDistrict));
  }

  if (matched.length === 0) {
    console.log(`[SKIPPED] No companies found matching "${rule.targetName}" or its aliases.`);
    return;
  }

  // Find or pick the primary target company
  let target = matched.find(c => norm(c.name) === norm(rule.targetName));
  if (!target) {
    // If exact target doesn't exist, use the oldest matching and rename it
    target = matched[0];
  }

  // Update target company details if needed
  target = await prisma.company.update({
    where: { id: target.id },
    data: {
      name: rule.targetName,
      ...(rule.preferredDistrict && !target.district ? { district: rule.preferredDistrict } : {}),
      is_account: matched.some(c => c.is_account) ? true : target.is_account,
    }
  });

  const duplicatesToDelete = matched.filter(c => c.id !== target.id);
  console.log(`\n--------------------------------------------------`);
  console.log(`Target: "${target.name}" [ID: ${target.id}] (District: ${target.district || 'none'}, Account: ${target.is_account})`);
  console.log(`Duplicates to merge & delete (${duplicatesToDelete.length}):`);
  duplicatesToDelete.forEach(d => console.log(`  - "${d.name}" [ID: ${d.id}] (District: ${d.district || 'none'})`));

  for (const dup of duplicatesToDelete) {
    await prisma.$transaction(async (tx) => {
      // 1. Reassign waybills sender
      const uSender = await tx.waybill.updateMany({
        where: { sender_company_id: dup.id },
        data: { sender_company_id: target.id, consignor_name: target.name }
      });

      // 2. Reassign waybills receiver
      const uReceiver = await tx.waybill.updateMany({
        where: { receiver_company_id: dup.id },
        data: { receiver_company_id: target.id, consignee_name: target.name }
      });

      // 3. Reassign waybills billed
      const uBilled = await tx.waybill.updateMany({
        where: { billed_company_id: dup.id },
        data: { billed_company_id: target.id }
      });

      // 4. Update plain text consignor/consignee names
      await tx.waybill.updateMany({
        where: { consignor_name: { equals: dup.name, mode: 'insensitive' } },
        data: { consignor_name: target.name }
      });

      await tx.waybill.updateMany({
        where: { consignee_name: { equals: dup.name, mode: 'insensitive' } },
        data: { consignee_name: target.name }
      });

      // 5. Delete duplicate company
      await tx.company.delete({
        where: { id: dup.id }
      });

      console.log(`  ✓ Merged & deleted "${dup.name}": sender=${uSender.count}, receiver=${uReceiver.count}, billed=${uBilled.count}`);
    });
  }
}

async function main() {
  console.log('=== MERGING REQUESTED DUPLICATE COMPANIES ===');
  console.log(`Connecting to: ${process.env.DATABASE_URL?.split('@')[1] || 'database'}\n`);

  const allCompanies = await prisma.company.findMany({
    orderBy: { created_at: 'asc' }
  });

  console.log(`Loaded ${allCompanies.length} total companies.`);

  for (const rule of MERGE_RULES) {
    await mergeRule(rule, allCompanies);
  }

  console.log('\n=== MERGE COMPLETED SUCCESSFULLY ===');
}

main()
  .catch(err => {
    console.error('Fatal error during merge:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
