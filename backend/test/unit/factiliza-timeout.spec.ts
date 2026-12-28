import { Logger } from '@nestjs/common';
import { lookupFactiliza } from '../../src/modules/personnel/factiliza-client';

jest.mock('@nestjs/common', () => ({
  Logger: class {
    log() {}
    warn() {}
  },
}));

describe('lookupFactiliza tiempos de espera', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  const success = () => new Response(JSON.stringify({
    success: true,
    data: { numero: '12345678', nombres: 'PRUEBA' },
  }), { status: 200 });

  it('recibe una respuesta lenta sin cancelar ni duplicar la consulta', async () => {
    const fetchMock = jest.fn((_url: unknown, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => resolve(success()), 15000);
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      });
    }));
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = lookupFactiliza('https://example.test', 'token', 10000, 'dni', '12345678');
    await jest.advanceTimersByTimeAsync(15000);
    await expect(result).resolves.toMatchObject({ firstName: 'PRUEBA' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('informa el tiempo agotado al finalizar el límite total', async () => {
    const fetchMock = jest.fn((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = lookupFactiliza('https://example.test', 'token', 10000, 'dni', '12345678');
    const assertion = expect(result).rejects.toMatchObject({ code: 'LOOKUP_TIMEOUT' });
    await jest.advanceTimersByTimeAsync(28000);
    await assertion;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reintenta cuando el proveedor responde con un error temporal', async () => {
    const fetchMock = jest.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: false, message: 'Tiempo acabado' }), { status: 200 }))
      .mockResolvedValueOnce(success());
    global.fetch = fetchMock as unknown as typeof fetch;

    await expect(lookupFactiliza('https://example.test', 'token', 10000, 'dni', '12345678'))
      .resolves.toMatchObject({ firstName: 'PRUEBA' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('informa el tiempo agotado si ocurre durante la lectura de la respuesta', async () => {
    const fetchMock = jest.fn((_url: unknown, init?: RequestInit) => Promise.resolve({
      status: 200,
      json: () => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      }),
    }));
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = lookupFactiliza('https://example.test', 'token', 10000, 'dni', '12345678');
    const assertion = expect(result).rejects.toMatchObject({ code: 'LOOKUP_TIMEOUT' });
    await jest.advanceTimersByTimeAsync(28000);
    await assertion;
  });
});
