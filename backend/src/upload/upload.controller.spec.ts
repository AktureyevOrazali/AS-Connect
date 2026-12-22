import { UploadController } from './upload.controller';

it('returns a readable multipart filename without changing its storage identity', () => {
  const controller = new UploadController();
  const name = 'Снимок экрана.png';
  for (const originalname of [Buffer.from(name).toString('latin1'), name]) {
    expect(
      controller.uploadFile({
        originalname,
        filename: 'stored.png',
      } as Express.Multer.File),
    ).toMatchObject({
      originalName: name,
      fileName: 'stored.png',
      path: '/uploads/stored.png',
    });
  }
});
