require('dotenv').config();
const prisma = require('../src/lib/prisma');

async function fix() {
  const wb = await prisma.waybill.findFirst({
    where: { waybill_number: 'SWL523' },
    include: { payment: true },
  });

  if (!wb) {
    console.log('SWL523 not found');
    return;
  }

  console.log('Current SWL523:', wb.waybill_number, wb.payment_mode, wb.payment);

  // Update waybill to credit mode
  await prisma.waybill.update({
    where: { id: wb.id },
    data: { payment_mode: 'credit' },
  });

  if (wb.payment) {
    const bookingDate = new Date(wb.booking_date);
    const dueDate = new Date(bookingDate.getFullYear(), bookingDate.getMonth() + 1, 15);
    await prisma.payment.update({
      where: { id: wb.payment.id },
      data: {
        status: 'credit',
        paid_date: null,
        payment_method: null,
        due_date: dueDate,
      },
    });
  }

  console.log('Successfully updated SWL523 to credit mode!');
}

fix().finally(() => prisma.$disconnect());
