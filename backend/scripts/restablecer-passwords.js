require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const bcrypt = require("bcryptjs");
const prisma = require("../src/config/database");
const readline = require("readline/promises");
const { stdin, stdout } = require("process");

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });

  try {
    const usuarios = await prisma.user.findMany({
      select: {
        id: true,
        nombre: true,
        email: true,
        role: true,
      },
    });

    console.table(usuarios);

    const email = (
      await rl.question("Email de la cuenta que querés restablecer: ")
    ).trim().toLowerCase();

    const usuario = usuarios.find(
      (u) => u.email.toLowerCase() === email
    );

    if (!usuario) {
      throw new Error("No se encontró ese usuario.");
    }

    const password = await rl.question("Nueva contraseña: ");

    if (password.length < 8) {
      throw new Error("La contraseña debe tener al menos 8 caracteres.");
    }

    const confirmacion = await rl.question("Confirmar contraseña: ");

    if (password !== confirmacion) {
      throw new Error("Las contraseñas no coinciden.");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.user.update({
      where: { id: usuario.id },
      data: { passwordHash },
    });

    console.log(`Contraseña actualizada para ${usuario.role}.`);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
