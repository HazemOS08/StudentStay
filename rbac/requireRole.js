// Role check based ONLY on the authenticated user (req.user, set by the
// session middleware in server.js). Headers/body are never trusted.
function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'You must be logged in' });
  }
  return next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'You must be logged in' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: "You don't have permission to do that" });
    }
    return next();
  };
}

module.exports = requireRole;
module.exports.requireAuth = requireAuth;
