import { classifyFactilizaResponse } from '../../src/modules/personnel/factiliza-outcome';
import { resolveSalary, resolveSchedule } from '../../src/modules/personnel/employee-schedule';

describe('classifyFactilizaResponse', () => {
  it('trata el aviso de tiempo del proveedor como timeout y no como documento inexistente', () => {
    expect(classifyFactilizaResponse(200, false, 'Tiempo acabado, vuelve a intentarlo.')).toBe('timeout');
    expect(classifyFactilizaResponse(200, true, '')).toBe('ok');
    expect(classifyFactilizaResponse(404, false, '')).toBe('not_found');
  });
});

describe('horario y sueldo', () => {
  it('rechaza un horario incompleto o invertido y acepta el turno nocturno', () => {
    expect(() => resolveSchedule('08:00', '', false)).toThrow(/ambas/);
    expect(() => resolveSchedule('18:00', '08:00', false)).toThrow(/posterior a la hora de entrada/);
    expect(resolveSchedule('22:00', '06:00', true).nightShift).toBe(true);
    expect(resolveSchedule('', '', false)).toEqual({ workStartTime: null, workEndTime: null, nightShift: false });
  });

  it('guarda el sueldo como decimal solo cuando hay monto y moneda', () => {
    expect(resolveSalary('', '').salaryAmount).toBeNull();
    expect(() => resolveSalary('-1', 'PEN')).toThrow(/mayor que cero/);
    expect(resolveSalary('1500.50', 'USD').salaryCurrency).toBe('USD');
  });
});
