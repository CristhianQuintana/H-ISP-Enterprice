import { detectImage } from '../../src/modules/personnel/employee-photo';

describe('detectImage', () => {
  it('recognizes JPEG, PNG and WebP signatures and rejects other bytes', () => {
    expect(detectImage(Buffer.from([0xff, 0xd8, 0xff, 0x00]))).toBe('image/jpeg');
    expect(detectImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    const webp = Buffer.alloc(12);
    webp.write('RIFF', 0, 'ascii');
    webp.write('WEBP', 8, 'ascii');
    expect(detectImage(webp)).toBe('image/webp');
    expect(detectImage(Buffer.from('not-an-image'))).toBeNull();
  });
});
