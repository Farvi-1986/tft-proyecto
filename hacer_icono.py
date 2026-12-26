"""Arma el ícono de la app con una foto (ui/icono_foto.png) recortada en un hexágono con borde dorado, como el logo de adentro.
Escribe ui/icon.ico (barra de tareas, .exe) y ui/icon.png. Para otra foto: cambiar el archivo y RECORTE."""
import math
import os
from PIL import Image, ImageDraw

UI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ui")
RECORTE = (0, 168, 366, 534)  # izquierda, arriba, derecha, abajo (cuadrado) en la foto
N = 1024


def hexagono(r):
    return [(N / 2 + r * math.sin(math.radians(60 * i)), N / 2 - r * math.cos(math.radians(60 * i))) for i in range(6)]


def dibujar(t):
    foto = Image.open(os.path.join(UI, "icono_foto.png")).convert("RGB").crop(RECORTE).resize((N, N), Image.LANCZOS)
    img = Image.new("RGBA", (N, N))
    ImageDraw.Draw(img).polygon(hexagono(N / 2), fill=(226, 180, 84, 255))
    m = Image.new("L", (N, N))
    ImageDraw.Draw(m).polygon(hexagono(N / 2 * (0.9 if t <= 32 else 0.93)), fill=255)
    img.paste(foto, (0, 0), m)
    return img.resize((t, t), Image.LANCZOS)


if __name__ == "__main__":
    ims = [dibujar(t) for t in (256, 128, 64, 48, 40, 32, 24, 20, 16)]
    ims[0].save(os.path.join(UI, "icon.png"))
    ims[0].save(os.path.join(UI, "icon.ico"), sizes=[i.size for i in ims], append_images=ims[1:])
