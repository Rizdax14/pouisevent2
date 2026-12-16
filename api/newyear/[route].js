// api/newyear/[route].js — the one Vercel function behind /api/newyear/{checkout,status,list}.
const { checkout, status, list } = require("../../lib/newyear/tickets");
const ROUTES = { checkout, status, list };

module.exports = async (req, res) => {
  const name = String((req.query && req.query.route) || "");
  if (!Object.prototype.hasOwnProperty.call(ROUTES, name)) return res.status(404).json({ error: "not found" });
  return ROUTES[name](req, res);
};
