function validarPortada(valor) {
  if (valor === undefined || valor === null || valor === "") return true;
  if (typeof valor !== "string") return false;

  if (valor.startsWith("/assets/img/")) {
    return !valor.split("/").includes("..");
  }

  if (valor.startsWith("https://")) {
    try {
      return new URL(valor).protocol === "https:";
    } catch {
      return false;
    }
  }

  const coincidencia = valor.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!coincidencia) return false;

  const [, formato, contenido] = coincidencia;
  const bytes = Buffer.from(contenido, "base64");
  if (bytes.length === 0 || bytes.length > 1024 * 1024) return false;

  if (formato === "jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (formato === "png") {
    return bytes.length >= 8 &&
      bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  return bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP";
}

module.exports = validarPortada;
