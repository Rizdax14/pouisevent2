// api/newyear/[route].js — the one Vercel function behind /api/newyear/<route>: ticketing and the photo wall.
const { checkout, status, list } = require("../../lib/newyear/tickets");
const photos = require("../../lib/newyear/photos");
const ROUTES = { checkout, status, list, "photo-upload": photos.upload, photos: photos.list, "photo-album": photos.album, "photo-gallery": photos.gallery, "photo-hide": photos.hide, "photo-delete": photos.remove, "photo-purge": photos.purge };

module.exports = async (req, res) => {
  const name = String((req.query && req.query.route) || "");
  if (!Object.prototype.hasOwnProperty.call(ROUTES, name)) return res.status(404).json({ error: "not found" });
  return ROUTES[name](req, res);
};
