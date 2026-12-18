import os
import struct
import zlib


def write_png(path, width, height, rgba_rows):
    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    raw = b"".join(b"\x00" + row for row in rgba_rows)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)


def render_icon(size):
    rows = []
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0
    radius = size * 0.42
    border_outer = size * 0.48
    inner_diamond = size * 0.24

    for y in range(size):
        row = bytearray()
        for x in range(size):
            dx = abs(x - cx)
            dy = abs(y - cy)
            manhattan = dx + dy

            # Dark obsidian background with subtle rounded corner transparency
            edge_dist = max(dx, dy)
            if edge_dist > border_outer:
                r, g, b, a = (0, 0, 0, 0)
            elif edge_dist > radius:
                # Amber-gold border frame
                r, g, b, a = (200, 155, 72, 255)
            elif abs(manhattan - radius * 0.88) < max(1.0, size * 0.06):
                # Outer PoE2 diamond ring in bright gold
                r, g, b, a = (232, 188, 102, 255)
            elif manhattan <= inner_diamond:
                # Inner warm amber gem core
                r, g, b, a = (176, 114, 42, 255)
            else:
                r, g, b, a = (20, 22, 28, 255)
            row.extend((r, g, b, a))
        rows.append(bytes(row))
    return rows


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    for size in (16, 48, 128):
        out = os.path.join(root, "src", "icons", f"icon-{size}.png")
        write_png(out, size, size, render_icon(size))
        print(f"Generated {out} ({size}x{size})")


if __name__ == "__main__":
    main()
