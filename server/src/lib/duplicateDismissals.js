const prisma = require('./prisma');

async function getDismissedClusters() {
  try {
    const records = await prisma.activityLog.findMany({
      where: {
        module: 'duplicate_review',
        action: 'DISMISS',
      },
      select: { record_id: true },
    });
    return records.map(r => r.record_id);
  } catch (err) {
    console.warn('[duplicateDismissals:get]', err.message);
    return [];
  }
}

async function dismissCluster(clusterId, user = null) {
  if (!clusterId) return await getDismissedClusters();
  try {
    const existing = await prisma.activityLog.findFirst({
      where: {
        module: 'duplicate_review',
        action: 'DISMISS',
        record_id: clusterId,
      },
    });

    if (!existing) {
      await prisma.activityLog.create({
        data: {
          module: 'duplicate_review',
          action: 'DISMISS',
          record_id: clusterId,
          description: 'Marked duplicate cluster as legitimate / approved',
          user_id: user?.id || null,
          user_name: user?.name || null,
        },
      });
    }

    return await getDismissedClusters();
  } catch (err) {
    console.warn('[duplicateDismissals:dismiss]', err.message);
    return await getDismissedClusters();
  }
}

async function restoreCluster(clusterId) {
  if (!clusterId) return await getDismissedClusters();
  try {
    await prisma.activityLog.deleteMany({
      where: {
        module: 'duplicate_review',
        record_id: clusterId,
      },
    });
    return await getDismissedClusters();
  } catch (err) {
    console.warn('[duplicateDismissals:restore]', err.message);
    return await getDismissedClusters();
  }
}

async function batchDismissClusters(clusterIds = [], user = null) {
  if (!Array.isArray(clusterIds) || clusterIds.length === 0) return await getDismissedClusters();
  try {
    const existing = await prisma.activityLog.findMany({
      where: {
        module: 'duplicate_review',
        action: 'DISMISS',
        record_id: { in: clusterIds }
      },
      select: { record_id: true }
    });
    const existingSet = new Set(existing.map(r => r.record_id));
    const toInsert = clusterIds.filter(id => id && !existingSet.has(id));

    if (toInsert.length > 0) {
      await prisma.activityLog.createMany({
        data: toInsert.map(id => ({
          module: 'duplicate_review',
          action: 'DISMISS',
          record_id: id,
          description: 'Marked duplicate cluster as legitimate / approved',
          user_id: user?.id || null,
          user_name: user?.name || null,
        })),
        skipDuplicates: true,
      });
    }
    return await getDismissedClusters();
  } catch (err) {
    console.warn('[duplicateDismissals:batchDismiss]', err.message);
    return await getDismissedClusters();
  }
}

module.exports = {
  getDismissedClusters,
  dismissCluster,
  batchDismissClusters,
  restoreCluster,
};
