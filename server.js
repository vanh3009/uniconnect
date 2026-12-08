/* Chạy trên máy/host thường: npm start. (Trên Vercel dùng api/index.js.) */
const app = require('./uniconnect.js');
module.exports = function (req, res) { return app.serverless(req, res); };
if (require.main === module) app.start(+process.env.PORT || 3000).catch(function (e) { console.error('Không khởi động được:', e.message); process.exit(1); });
