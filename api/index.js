// Vercel Serverless Entry Point - Smart Way Logistics API (v1.1.1)
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();
dotenv.config({ path: path.join(__dirname, '../server/.env') });

if (!process.env.DIRECT_URL && process.env.DATABASE_URL) {
  process.env.DIRECT_URL = process.env.DATABASE_URL;
}


const app = require('../server/src/index.js');

module.exports = app;
