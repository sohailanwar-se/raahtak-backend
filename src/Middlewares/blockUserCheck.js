export default function block_user_check(req, res, next) {
  if (req.user && req.user.status === "block") {
    return res.status(403).json({ message: "Your account is blocked. Action not allowed." });
  }
  next();
} 