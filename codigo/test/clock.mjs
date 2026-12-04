// Relógio fixo para os testes: o app usa new Date() para saber o dia de hoje e o mês atual.
const RealDate = Date;
let fixed = new RealDate('2026-12-04T10:00:00').getTime();

class FakeDate extends RealDate {
  constructor(...args) {
    super(...(args.length ? args : [fixed]));
  }
  static now() {
    return fixed;
  }
}
globalThis.Date = FakeDate;

/** Muda o “hoje” dos testes (ex.: '2026-12-04'). */
export function setToday(iso) {
  fixed = new RealDate(`${iso}T10:00:00`).getTime();
}
