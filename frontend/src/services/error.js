/** Error de la API: estado HTTP (0 = sin conexión), mensaje para mostrar y errores por campo (422). */
export class ErrorApi extends Error {
  constructor(estado, mensaje, errores = null, codigo = null) {
    super(mensaje);
    this.estado = estado;
    this.errores = errores;
    this.codigo = codigo;
  }
}
