import zlib from 'node:zlib';

// What PoB's Export -> Generate produces: zlib deflate, base64 with - and _ instead of + and /.
// The inverse of src/core/pob-code.js decodePobCode; used to make test inputs.
export function encodePobCode(xml) {
  return zlib.deflateSync(Buffer.from(xml, 'utf8')).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
}
