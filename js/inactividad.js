import { alCambiarSesion, marcarUso, salir, ultimoUso, usuario } from './sesion.js';

/*
 * Cierra la sesión sola después de 30 minutos sin tocar la página, por si alguien deja el panel abierto en
 * un equipo compartido. La hora del último uso se guarda en el navegador: cuenta igual para todas las
 * pestañas, y también si cerraron la página o el equipo se durmió. Un minuto antes sale un aviso.
 */
export const MINUTOS = 30;
const LIMITE = MINUTOS * 60000;
const AVISO = 60000;
const USOS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove'];

/** ¿Pasó el tiempo sin uso? Si no hay hora anotada, o quedó en el futuro (cambiaron el reloj), también. */
export function vencida(ahora = Date.now()) {
  const sin = ahora - ultimoUso();
  return !(sin >= -60000 && sin < LIMITE);
}

/** alCerrar(porTiempo): se llama cuando la sesión se cerró (aquí o en otra pestaña), para quitar los datos de la pantalla. */
export function vigilarInactividad(alCerrar) {
  const cartel = document.createElement('div');
  cartel.className = 'ad-toast ad-inactiva';
  cartel.setAttribute('role', 'alert');
  cartel.hidden = true;
  document.body.append(cartel);
  if (cartel.showPopover) cartel.popover = 'manual'; // para que se vea encima de una ficha abierta

  const avisar = (si) => {
    if (cartel.hidden !== si) return;
    cartel.hidden = !si;
    cartel.textContent = si ? 'Por seguridad, la sesión se va a cerrar en un minuto. Toque la pantalla para seguir.' : '';
    if (cartel.popover) { if (si) cartel.showPopover(); else cartel.hidePopover(); }
  };

  /** Devuelve true si la cerró. */
  const revisar = () => {
    if (!usuario()) { avisar(false); return false; }
    if (vencida()) {
      avisar(false);
      salir('local'); // solo en este equipo; se borra de aquí de una vez, aunque no haya internet
      alCerrar(true);
      return true;
    }
    avisar(document.visibilityState === 'visible' && Date.now() - ultimoUso() >= LIMITE - AVISO);
    return false;
  };

  let marcado = 0;
  const enUso = (e) => {
    if (!usuario()) return;
    // primero revisa: el toque que despierta el equipo no revive una sesión que ya venció
    if (cartel.hidden && Date.now() - marcado >= 0 && Date.now() - marcado < 5000) return;
    if (revisar()) { e.preventDefault(); e.stopPropagation(); return; }
    marcado = Date.now();
    marcarUso();
    avisar(false);
  };
  for (const t of USOS) document.addEventListener(t, enUso, { capture: true, passive: t === 'wheel' || t === 'touchmove' });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') revisar(); });
  window.addEventListener('pageshow', revisar);
  setInterval(revisar, 10000);

  // si se cerró en otra pestaña, aquí también
  alCambiarSesion(() => { if (!usuario()) { avisar(false); alCerrar(vencida()); } });
}
