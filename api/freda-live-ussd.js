module.exports = function (_req, res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(410).json({ error: 'payment_method_removed' });
};