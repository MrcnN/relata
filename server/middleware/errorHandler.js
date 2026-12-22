/**
 * Eşleşmeyen API rotaları için 404 yanıtı üretir.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    ok: false,
    message: `İstenen uç nokta bulunamadı: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Yakalanmamış sunucu hatalarını standart JSON formatında döner.
 */
export function errorHandler(err, _req, res, _next) {
  console.error('Sunucu hatası:', err);
  const status = err.statusCode || err.status || 500;
  const message =
    status >= 500
      ? 'Sunucu tarafında beklenmeyen bir hata oluştu.'
      : err.message || 'İstek işlenemedi.';

  res.status(status).json({
    ok: false,
    message,
  });
}
