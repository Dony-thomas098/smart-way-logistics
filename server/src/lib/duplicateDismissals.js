const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', '..', 'data', 'dismissed_duplicates.json');

function ensureDataDir() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function getDismissedClusters() {
  try {
    ensureDataDir();
    if (!fs.existsSync(DATA_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[duplicateDismissals:read]', err.message);
    return [];
  }
}

function dismissCluster(clusterId) {
  if (!clusterId) return getDismissedClusters();
  try {
    ensureDataDir();
    const current = getDismissedClusters();
    if (!current.includes(clusterId)) {
      current.push(clusterId);
      fs.writeFileSync(DATA_FILE, JSON.stringify(current, null, 2), 'utf8');
    }
    return current;
  } catch (err) {
    console.warn('[duplicateDismissals:dismiss]', err.message);
    return getDismissedClusters();
  }
}

function restoreCluster(clusterId) {
  if (!clusterId) return getDismissedClusters();
  try {
    ensureDataDir();
    const current = getDismissedClusters().filter(id => id !== clusterId);
    fs.writeFileSync(DATA_FILE, JSON.stringify(current, null, 2), 'utf8');
    return current;
  } catch (err) {
    console.warn('[duplicateDismissals:restore]', err.message);
    return getDismissedClusters();
  }
}

module.exports = {
  getDismissedClusters,
  dismissCluster,
  restoreCluster
};
