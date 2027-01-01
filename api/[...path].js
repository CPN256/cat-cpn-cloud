// Catch all /api/* requests and dispatch them through the shared Express application.
const app = require("../src/app");
module.exports = (req, res) => app(req, res);
