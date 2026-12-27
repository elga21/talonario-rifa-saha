/**
 * Google Apps Script - Backend para Talonario de Rifa Digital (HAVIT M9078)
 * Hoja de cálculo vinculada:
 * https://docs.google.com/spreadsheets/d/1CodCDNALowFffh5XGy4VnTNFe8AGc-zdmXW-QmbEDPo/edit?usp=sharing
 */

const SPREADSHEET_ID = '1CodCDNALowFffh5XGy4VnTNFe8AGc-zdmXW-QmbEDPo';
const SHEET_NAME = 'Rifa';
// Cambia este PIN antes de publicar tu aplicación web
const ADMIN_PIN = '1119';

function getOrInitSheet_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    const headers = [['Numero', 'Estado', 'Nombre', 'Telefono', 'Fecha_Reserva', 'Fecha_Pago']];
    sheet.getRange(1, 1, 1, 6).setValues(headers);
    sheet.getRange(1, 1, 1, 6).setFontWeight('bold').setBackground('#111827').setFontColor('#ffffff');

    const rows = [];
    for (let i = 0; i < 100; i++) {
      const num = i < 10 ? '0' + i : String(i);
      rows.push([num, 'Disponible', '', '', '', '']);
    }
    sheet.getRange(2, 1, 100, 6).setValues(rows);
    sheet.getRange(2, 1, 100, 1).setNumberFormat('@');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

/**
 * Ejecuta esta función manualmente una vez desde el editor de Apps Script
 * si deseas inicializar la hoja de inmediato y otorgar permisos.
 */
function setupSheet() {
  getOrInitSheet_();
  return 'Hoja Rifa inicializada correctamente con los números 00 al 99.';
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function maskPhone_(phone) {
  const str = String(phone || '').trim();
  if (str.length <= 4) return str ? '****' : '';
  return '******' + str.slice(-4);
}

function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = params.action || 'list';
    const pin = params.pin || '';
    const isAdmin = pin === ADMIN_PIN;

    if (action === 'verifyAdmin') {
      return jsonResponse_({ ok: isAdmin, isAdmin: isAdmin });
    }

    const sheet = getOrInitSheet_();
    const values = sheet.getRange(2, 1, 100, 6).getValues();

    const numbers = values.map(function (row) {
      const num = String(row[0]).padStart(2, '0');
      const estado = String(row[1] || 'Disponible');
      const nombre = String(row[2] || '');
      const telefono = String(row[3] || '');
      const fechaReserva = row[4] ? String(row[4]) : '';
      const fechaPago = row[5] ? String(row[5]) : '';

      return {
        numero: num,
        estado: estado,
        nombre: isAdmin ? nombre : (nombre ? nombre.split(' ')[0] : ''),
        telefono: isAdmin ? telefono : maskPhone_(telefono),
        fechaReserva: fechaReserva,
        fechaPago: fechaPago
      };
    });

    return jsonResponse_({
      ok: true,
      isAdmin: isAdmin,
      numbers: numbers,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = body.action;

    const sheet = getOrInitSheet_();
    const range = sheet.getRange(2, 1, 100, 6);
    const values = range.getValues();

    if (action === 'reserve') {
      const selected = Array.isArray(body.numbers) ? body.numbers.map(function (n) {
        return String(n).padStart(2, '0');
      }) : [];
      const nombre = String(body.nombre || '').trim();
      const telefono = String(body.telefono || '').trim();

      if (!selected.length) {
        return jsonResponse_({ ok: false, error: 'Debes seleccionar al menos un número.' });
      }
      if (!nombre || !telefono) {
        return jsonResponse_({ ok: false, error: 'Nombre y teléfono son obligatorios.' });
      }

      // Verificar disponibilidad atómica dentro del lock
      const conflicts = [];
      const rowIndexes = [];

      selected.forEach(function (num) {
        const idx = parseInt(num, 10);
        if (isNaN(idx) || idx < 0 || idx > 99) {
          conflicts.push(num);
          return;
        }
        const currentStatus = String(values[idx][1] || 'Disponible');
        if (currentStatus !== 'Disponible') {
          conflicts.push(num);
        } else {
          rowIndexes.push(idx);
        }
      });

      if (conflicts.length > 0) {
        return jsonResponse_({
          ok: false,
          code: 'CONFLICT',
          conflicts: conflicts,
          error: 'Los siguientes números ya fueron apartados o pagados: ' + conflicts.join(', ')
        });
      }

      const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
      rowIndexes.forEach(function (idx) {
        values[idx][1] = 'Apartado';
        values[idx][2] = nombre;
        values[idx][3] = telefono;
        values[idx][4] = now;
        values[idx][5] = '';
      });

      range.setValues(values);
      SpreadsheetApp.flush();

      return jsonResponse_({
        ok: true,
        reserved: selected,
        nombre: nombre,
        telefono: telefono,
        timestamp: now
      });
    }

    if (action === 'confirmPayment' || action === 'releaseNumber') {
      if (String(body.pin || '') !== ADMIN_PIN) {
        return jsonResponse_({ ok: false, error: 'PIN de administrador incorrecto.' });
      }

      const targetNumbers = Array.isArray(body.numbers)
        ? body.numbers
        : (body.numero !== undefined ? [body.numero] : []);

      if (!targetNumbers.length) {
        return jsonResponse_({ ok: false, error: 'No se especificaron números.' });
      }

      const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');

      targetNumbers.forEach(function (n) {
        const idx = parseInt(String(n).padStart(2, '0'), 10);
        if (isNaN(idx) || idx < 0 || idx > 99) return;

        if (action === 'confirmPayment') {
          values[idx][1] = 'Pagado';
          values[idx][5] = now;
        } else if (action === 'releaseNumber') {
          values[idx][1] = 'Disponible';
          values[idx][2] = '';
          values[idx][3] = '';
          values[idx][4] = '';
          values[idx][5] = '';
        }
      });

      range.setValues(values);
      SpreadsheetApp.flush();

      return jsonResponse_({ ok: true, action: action, numbers: targetNumbers });
    }

    return jsonResponse_({ ok: false, error: 'Acción no reconocida.' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}
