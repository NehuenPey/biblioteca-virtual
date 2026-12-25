function logger(req, res, next) {
  const fecha = new Date().toISOString();

  console.log(`[${fecha}] ${req.method} ${req.path}`);

  next();
}

module.exports = logger;
