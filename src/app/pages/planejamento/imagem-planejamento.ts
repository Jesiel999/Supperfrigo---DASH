export async function prepararImagemPlanejamento(arquivo: Blob): Promise<Blob> {
  if (arquivo.size > 12_000_000) throw new Error('Escolha uma imagem de até 12 MB.');
  const imagem = await createImageBitmap(arquivo);
  const canvas = document.createElement('canvas');
  try {
    const escala = Math.min(1, 960 / imagem.width, 540 / imagem.height);
    canvas.width = Math.max(1, Math.round(imagem.width * escala));
    canvas.height = Math.max(1, Math.round(imagem.height * escala));
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('Não foi possível preparar a imagem.');
    contexto.fillStyle = '#fff';
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
  } finally {
    imagem.close();
  }
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.72));
  if (!blob || blob.size > 300_000) throw new Error('Escolha uma imagem menor.');
  return blob;
}
