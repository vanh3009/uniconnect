/* Điểm vào duy nhất của Vercel: mọi đường dẫn (trừ tệp tĩnh trong public/) được vercel.json chuyển về đây. */
const app = require('../uniconnect.js');
module.exports = function (req, res) { return app.serverless(req, res); };
