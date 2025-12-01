const express = require('express');
const router = express.Router();
const { body, param, query, validationResult } = require('express-validator');
const sql = require('mssql');
const moment = require('moment');

// --- Helpers ---
function formatDateToSQL(date) {
  if (!date) return null;
  const dt = new Date(date);
  return dt.toISOString().split('T')[0];
}

function isDateInCurrentMonth(dateInput) {
  if (!dateInput) return false;

  let dateStr;

  // Si es objeto Date
  if (dateInput instanceof Date) {
    dateStr = dateInput.toISOString().split('T')[0];
  }
  // Si es string
  else if (typeof dateInput === 'string') {
    // Si viene con hora (ISO 8601 con "T")
    if (dateInput.includes('T')) {
      dateStr = dateInput.split('T')[0];
    } else {
      dateStr = dateInput;
    }
  }
  // Si no es ni string ni Date (ej: número timestamp)
  else {
    dateStr = new Date(dateInput).toISOString().split('T')[0];
  }

  const [year, month] = dateStr.split('-').map(Number);
  const now = new Date();
  return year === now.getFullYear() && (month - 1) === now.getMonth();
}


// --- Validation Middlewares ---
const validarVisita = [
  body('cedula')
    .exists().withMessage('Cédula es obligatoria')
    .bail()
    .isLength({ min: 6, max: 15 }).withMessage('Cédula debe tener entre 6 y 15 caracteres')
    .isNumeric().withMessage('La cédula solo puede contener números'),
  body('nombre').optional().isString().withMessage('Nombre inválido'),
  body('apellido').optional().isString().withMessage('Apellido inválido'),
  body('empresa').optional().isString().withMessage('Empresa inválida'),
  body('area')
    .exists().withMessage('Área requerida')
    .isString().withMessage('Área inválida'),
  body('elementos_ingresa')
    .exists().withMessage('Elementos ingresados requeridos')
    .isString().withMessage('Elementos inválidos'),
  body('autoriza_ingreso')
    .exists().withMessage('Autorizador requerido')
    .isString().withMessage('Autorizador inválido'),
  body('placa')
    .optional()
    .isLength({ max: 6 }).withMessage('Máximo 6 caracteres para placa'),
  body('carnet').optional(),
  body('arl_entidad')
    .exists().withMessage('Entidad ARL requerida')
    .isString(),
  body('arl_mes_vigencia')
    .exists().isISO8601().withMessage('Mes de vigencia ARL inválido'),
  body('eps_entidad')
    .exists().withMessage('Entidad EPS requerida')
    .isString(),
  body('eps_mes_vigencia')
    .exists().isISO8601().withMessage('Mes de vigencia EPS inválido'),
];

const validarCedulaQuery = [
  query('cedula')
    .exists().withMessage('Cédula requerida')
    .isNumeric().withMessage('Solo números'),
];

const validarARLEPS = [
  body('cedula')
    .exists().withMessage('Cédula obligatoria')
    .isNumeric().withMessage('Cédula inválida'),
  body('arl_entidad')
    .exists().notEmpty().withMessage('Entidad ARL requerida'),
  body('arl_mes_vigencia')
    .exists().isISO8601().withMessage('Fecha ARL inválida'),
  body('eps_entidad')
    .exists().notEmpty().withMessage('Entidad EPS requerida'),
  body('eps_mes_vigencia')
    .exists().isISO8601().withMessage('Fecha EPS inválida'),
];

const validarVisitaId = [
  param('id')
    .exists().withMessage('ID requerido')
    .isInt().withMessage('ID debe ser número entero'),
];

// Middleware para manejo común de errores de validación
function manejarErrores(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  next();
}

router.get('/visitas', async (req, res) => {
  try {
    const pool = req.pool;

    // Consulta global sin filtros
    const query = `
      WITH VisitasNumeradas AS (
        SELECT 
          v.*,
          ROW_NUMBER() OVER (PARTITION BY v.persona_id ORDER BY v.id) as visita_num
        FROM visitas v
      ),
      ARLNumeradas AS (
        SELECT 
          a.*,
          ROW_NUMBER() OVER (PARTITION BY a.persona_id ORDER BY a.id) as arl_num
        FROM arl a
      ),
      EPSNumeradas AS (
        SELECT 
          e.*,
          ROW_NUMBER() OVER (PARTITION BY e.persona_id ORDER BY e.id) as eps_num
        FROM eps e
      )
      SELECT
        p.id AS persona_id,
        p.cedula, p.nombre, p.apellido, p.empresa,

        v.id AS id, -- 👈 aquí ya se devuelve como id
        v.area, v.elementos_ingresa, v.autoriza_ingreso, v.placa,
        v.hora_ingreso, v.hora_salida, v.carnet AS visita_carnet,

        a.id AS arl_id,
        a.entidad AS arl_entidad,
        FORMAT(a.mes_vigencia, 'yyyy-MM') AS arl_mes_vigencia,

        e.id AS eps_id,
        e.entidad AS eps_entidad,
        FORMAT(e.mes_vigencia, 'yyyy-MM') AS eps_mes_vigencia

      FROM personas p
      LEFT JOIN VisitasNumeradas v ON p.id = v.persona_id
      LEFT JOIN ARLNumeradas a ON p.id = a.persona_id AND a.arl_num = v.visita_num
      LEFT JOIN EPSNumeradas e ON p.id = e.persona_id AND e.eps_num = v.visita_num
      ORDER BY v.id ASC;
    `;

    const result = await pool.request().query(query);

    // Transformar las fechas de vigencia (asegurando formato YYYY-MM)
    const formattedData = result.recordset.map(item => ({
      ...item,
      arl_mes_vigencia: item.arl_mes_vigencia
        ? moment(item.arl_mes_vigencia).format('YYYY-MM')
        : null,
      eps_mes_vigencia: item.eps_mes_vigencia
        ? moment(item.eps_mes_vigencia).format('YYYY-MM')
        : null
    }));

    res.json({
      total_registros: formattedData.length,
      data: formattedData
    });

  } catch (error) {
    console.error('❌ Error en GET /visitas:', error.message);
    res.status(500).json({ error: error.message });
  }
});



router.post('/visitas', async (req, res) => {
  const {
    cedula, nombre, apellido, empresa, area, elementos_ingresa, autoriza_ingreso,
    placa, visita_carnet, carnet, // Aceptamos ambos nombres
    arl_entidad, arl_mes_vigencia, eps_entidad, eps_mes_vigencia,
    hora_ingreso, hora_salida
  } = req.body;

  // Usar visita_carnet si está disponible, sino carnet
  const carnetVisita = visita_carnet || carnet || null;

  // Validación básica de campos obligatorios
  const camposRequeridos = {
    cedula, nombre, apellido, empresa, area,
    elementos_ingresa, autoriza_ingreso,
    arl_entidad, arl_mes_vigencia,
    eps_entidad, eps_mes_vigencia,
    hora_ingreso
  };

  for (const [campo, valor] of Object.entries(camposRequeridos)) {
    if (!valor) {
      return res.status(400).json({
        error: `Falta el campo obligatorio: ${campo}`,
        camposRequeridos: Object.keys(camposRequeridos)
      });
    }
  }

  // Función para validar que sea exactamente el mes actual
  function esMesActual(dateStr) {
    if (!dateStr) return false;

    // Extraer año y mes
    const [year, month] = dateStr.split('-').map(Number);
    if (!year || !month) return false;

    const now = new Date();
    return (
      year === now.getFullYear() &&
      month === (now.getMonth() + 1) // Meses en JS son 0-11
    );
  }

  // Obtener el mes actual en formato YYYY-MM
  const now = new Date();
  const mesActual = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  // Validar fechas - deben ser exactamente el mes actual
  if (!esMesActual(arl_mes_vigencia) || !esMesActual(eps_mes_vigencia)) {
    return res.status(400).json({
      error: 'Las fechas de ARL y EPS deben ser exactamente del mes actual',
      mes_actual_requerido: mesActual,
      arl_mes_vigencia_recibida: arl_mes_vigencia,
      eps_mes_vigencia_recibida: eps_mes_vigencia,
      formato_esperado: 'YYYY-MM'
    });
  }

  try {
    const pool = req.pool;

    // 1. Manejo de la persona (sin campo carnet)
    const personaQuery = await pool.request()
      .input('cedula', cedula)
      .query('SELECT id FROM personas WHERE cedula = @cedula');

    let personaId;

    if (personaQuery.recordset.length === 0) {
      // Insertar nueva persona SIN campo carnet
      const result = await pool.request()
        .input('cedula', cedula)
        .input('nombre', nombre)
        .input('apellido', apellido)
        .input('empresa', empresa)
        .query(`
          INSERT INTO personas (cedula, nombre, apellido, empresa)
          OUTPUT INSERTED.id
          VALUES (@cedula, @nombre, @apellido, @empresa)
        `);
      personaId = result.recordset[0].id;
    } else {
      personaId = personaQuery.recordset[0].id;

      // Actualizar datos básicos de persona
      await pool.request()
        .input('id', personaId)
        .input('nombre', nombre)
        .input('apellido', apellido)
        .input('empresa', empresa)
        .query('UPDATE personas SET nombre = @nombre, apellido = @apellido, empresa = @empresa WHERE id = @id');
    }

    // 2. Insertar ARL (convertir a fecha completa YYYY-MM-DD)
    await pool.request()
      .input('persona_id', personaId)
      .input('entidad', arl_entidad)
      .input('mes_vigencia', `${arl_mes_vigencia}-01`)
      .query(`
        INSERT INTO arl (persona_id, entidad, mes_vigencia)
        VALUES (@persona_id, @entidad, @mes_vigencia)
      `);

    // 3. Insertar EPS (convertir a fecha completa YYYY-MM-DD)
    await pool.request()
      .input('persona_id', personaId)
      .input('entidad', eps_entidad)
      .input('mes_vigencia', `${eps_mes_vigencia}-01`)
      .query(`
        INSERT INTO eps (persona_id, entidad, mes_vigencia)
        VALUES (@persona_id, @entidad, @mes_vigencia)
      `);

    // 4. Insertar visita con visita_carnet
    await pool.request()
      .input('persona_id', personaId)
      .input('area', area)
      .input('elementos_ingresa', elementos_ingresa)
      .input('autoriza_ingreso', autoriza_ingreso)
      .input('placa', placa || null)
      .input('carnet', carnetVisita)
      .input('hora_ingreso', hora_ingreso)
      .input('hora_salida', hora_salida || null)
      .query(`
        INSERT INTO visitas 
          (persona_id, area, elementos_ingresa, autoriza_ingreso, placa, carnet, hora_ingreso, hora_salida)
        VALUES 
          (@persona_id, @area, @elementos_ingresa, @autoriza_ingreso, @placa, @carnet, @hora_ingreso, @hora_salida)
      `);

    res.status(201).json({
      success: true,
      message: 'Visita registrada correctamente',
      data: {
        personaId,
        visita: {
          area, elementos_ingresa, autoriza_ingreso,
          placa, carnet: carnetVisita,
          hora_ingreso, hora_salida
        },
        arl: { entidad: arl_entidad, mes_vigencia: arl_mes_vigencia },
        eps: { entidad: eps_entidad, mes_vigencia: eps_mes_vigencia }
      }
    });

  } catch (error) {
    console.error('Error en POST /visitas:', {
      message: error.message,
      stack: error.stack,
      body: req.body
    });

    res.status(500).json({
      error: 'Error interno del servidor',
      ...(process.env.NODE_ENV === 'development' && {
        detail: error.message
      })
    });
  }
});


// 2. Get persona y visitas por cédula
router.get('/visitas/cedula', validarCedulaQuery, manejarErrores, async (req, res) => {
  const { cedula } = req.query;
  try {
    const pool = req.pool;
    const personaRes = await pool.request().input('cedula', cedula).query('SELECT * FROM personas WHERE cedula = @cedula');

    if (personaRes.recordset.length === 0) {
      return res.json({
        exists: false,
        persona: { cedula, nombre: '', apellido: '', empresa: '', carnet: '' },
        visits: [],
        arl: null,
        eps: null
      });
    }

    const persona = personaRes.recordset[0];
    const visitsRes = await pool.request().input('persona_id', persona.id).query('SELECT * FROM visitas WHERE persona_id = @persona_id ORDER BY hora_ingreso DESC');
    const arlRes = await pool.request().input('persona_id', persona.id).query('SELECT TOP 1 * FROM arl WHERE persona_id = @persona_id ORDER BY mes_vigencia DESC');

    let epsRes;
    try {
      epsRes = await pool.request().input('persona_id', persona.id).query('SELECT TOP 1 * FROM eps WHERE persona_id = @persona_id ORDER BY mes_vigencia DESC');
    } catch {
      epsRes = await pool.request().input('persona_id', persona.id).query('SELECT TOP 1 * FROM eps WHERE persona_id = @persona_id ORDER BY fecha_vencimiento DESC');
    }

    res.json({
      exists: true,
      persona,
      visits: visitsRes.recordset,
      arl: arlRes.recordset[0] || null,
      eps: epsRes.recordset[0] || null
    });
  } catch (error) {
    console.error('Error fetching persona visits:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Servicio para actualizar el registro con arl y eps
/* router.patch('/visitas/:id', validarVisitaId, async (req, res) => {
  const visitaId = req.params.id;

  // Validaciones iniciales
  if (!visitaId) {
    return res.status(400).json({ error: 'Se requiere ID de visita' });
  }

  if (!req.body || Object.keys(req.body).length === 0) {
    return res.status(400).json({ error: 'No se enviaron datos para actualizar' });
  }

  // Campos agrupados por tabla
  const personaFields = ['cedula', 'nombre', 'apellido', 'empresa', 'carnet'];
  const visitaFields = [
    'area', 'elementos_ingresa', 'autoriza_ingreso',
    'placa', 'hora_ingreso', 'hora_salida'
  ];
  const arlFields = ['arl_entidad', 'arl_mes_vigencia'];
  const epsFields = ['eps_entidad', 'eps_mes_vigencia'];

  // Identificar qué campos se quieren actualizar
  const personaUpdates = {};
  const visitaUpdates = {};
  const arlUpdates = {};
  const epsUpdates = {};

  for (const [key, val] of Object.entries(req.body)) {
    if (personaFields.includes(key)) personaUpdates[key] = val !== undefined ? val : null;
    if (visitaFields.includes(key)) {
      if (['hora_ingreso', 'hora_salida'].includes(key)) {
        visitaUpdates[key] = (val === null || val === 'null' || val === undefined)
          ? null
          : new Date(val);
      } else {
        visitaUpdates[key] = val !== undefined ? val : null;
      }
    }
    if (arlFields.includes(key)) arlUpdates[key] = val !== undefined ? val : null;
    if (epsFields.includes(key)) epsUpdates[key] = val !== undefined ? val : null;
  }

  // Verificar que haya al menos un campo válido para actualizar
  if (
    Object.keys(personaUpdates).length === 0 &&
    Object.keys(visitaUpdates).length === 0 &&
    Object.keys(arlUpdates).length === 0 &&
    Object.keys(epsUpdates).length === 0
  ) {
    return res.status(400).json({ error: 'No se enviaron campos válidos para actualizar' });
  }

  let transaction;
  try {
    const pool = req.pool;
    transaction = new sql.Transaction(pool);
    await transaction.begin();

    const reqTxn = new sql.Request(transaction);

    // 1. Obtener persona_id de la visita
    const visitRes = await reqTxn.input('id', sql.Int, visitaId)
      .query('SELECT persona_id FROM visitas WHERE id = @id');

    if (visitRes.recordset.length === 0) {
      await transaction.rollback();
      return res.status(404).json({ error: 'Visita no encontrada' });
    }

    const personaId = visitRes.recordset[0].persona_id;

    // 2. Actualizar tabla personas (si hay campos)
    if (Object.keys(personaUpdates).length > 0) {
      let setClauses = [];
      let reqPersona = new sql.Request(transaction);
      let paramIndex = 0;

      for (const [key, val] of Object.entries(personaUpdates)) {
        setClauses.push(`${key} = @p${paramIndex}`);
        reqPersona.input(`p${paramIndex}`, val);
        paramIndex++;
      }

      reqPersona.input('id', sql.Int, personaId);
      await reqPersona.query(`UPDATE personas SET ${setClauses.join(', ')} WHERE id = @id`);

      // Actualizar carnet en visitas si se modificó
      if ('carnet' in personaUpdates) {
        await reqTxn.input('persona_id', sql.Int, personaId)
          .input('carnet', sql.VarChar, personaUpdates.carnet)
          .query('UPDATE visitas SET visita_carnet = @carnet WHERE persona_id = @persona_id');
      }
    }

    // 3. Actualizar tabla visitas (si hay campos)
    if (Object.keys(visitaUpdates).length > 0) {
      let setClauses = [];
      let reqVisita = new sql.Request(transaction);
      let paramIndex = 0;

      for (const [key, val] of Object.entries(visitaUpdates)) {
        setClauses.push(`${key} = @v${paramIndex}`);
        reqVisita.input(`v${paramIndex}`, val);
        paramIndex++;
      }

      reqVisita.input('id', sql.Int, visitaId);
      await reqVisita.query(`UPDATE visitas SET ${setClauses.join(', ')} WHERE id = @id`);
    }

    // 4. Manejar ARL (si hay campos)
    if (Object.keys(arlUpdates).length > 0) {
      const entidad = arlUpdates.arl_entidad !== undefined ? arlUpdates.arl_entidad : null;
      const mes_vigencia = arlUpdates.arl_mes_vigencia
        ? formatDateToSQL(arlUpdates.arl_mes_vigencia)
        : null;

      if (entidad !== null || mes_vigencia !== null) {
        const reqARL = new sql.Request(transaction);
        reqARL.input('persona_id', sql.Int, personaId);
        reqARL.input('entidad', sql.VarChar, entidad);
        reqARL.input('mes_vigencia', sql.Date, mes_vigencia);

        // Verificar si ya existe un registro para este mes
        const arlExistente = await reqARL.query(`
          SELECT id FROM arl 
          WHERE persona_id = @persona_id 
          AND mes_vigencia = @mes_vigencia
        `);

        if (arlExistente.recordset.length > 0) {
          await reqARL.query(`
            UPDATE arl SET 
              entidad = @entidad, 
              updated_at = GETDATE()
            WHERE persona_id = @persona_id 
            AND mes_vigencia = @mes_vigencia
          `);
        } else {
          await reqARL.query(`
            INSERT INTO arl (
              persona_id, 
              entidad, 
              mes_vigencia, 
              created_at, 
              updated_at
            ) VALUES (
              @persona_id, 
              @entidad, 
              @mes_vigencia, 
              GETDATE(), 
              GETDATE()
            )
          `);
        }
      }
    }

    // 5. Manejar EPS (si hay campos)
    if (Object.keys(epsUpdates).length > 0) {
      const entidad = epsUpdates.eps_entidad !== undefined ? epsUpdates.eps_entidad : null;
      const mes_vigencia = epsUpdates.eps_mes_vigencia
        ? formatDateToSQL(epsUpdates.eps_mes_vigencia)
        : null;

      if (entidad !== null || mes_vigencia !== null) {
        const reqEPS = new sql.Request(transaction);
        reqEPS.input('persona_id', sql.Int, personaId);
        reqEPS.input('entidad', sql.VarChar, entidad);
        reqEPS.input('mes_vigencia', sql.Date, mes_vigencia);

        // Verificar si ya existe un registro para este mes
        const epsExistente = await reqEPS.query(`
          SELECT id FROM eps 
          WHERE persona_id = @persona_id 
          AND mes_vigencia = @mes_vigencia
        `);

        if (epsExistente.recordset.length > 0) {
          await reqEPS.query(`
            UPDATE eps SET 
              entidad = @entidad, 
              updated_at = GETDATE()
            WHERE persona_id = @persona_id 
            AND mes_vigencia = @mes_vigencia
          `);
        } else {
          await reqEPS.query(`
            INSERT INTO eps (
              persona_id, 
              entidad, 
              mes_vigencia, 
              created_at, 
              updated_at
            ) VALUES (
              @persona_id, 
              @entidad, 
              @mes_vigencia, 
              GETDATE(), 
              GETDATE()
            )
          `);
        }
      }
    }

    await transaction.commit();
    return res.json({
      success: true,
      message: 'Visita actualizada correctamente',
      updatedFields: {
        persona: Object.keys(personaUpdates),
        visita: Object.keys(visitaUpdates),
        arl: Object.keys(arlUpdates),
        eps: Object.keys(epsUpdates)
      }
    });

  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        console.error('Error al hacer rollback:', rollbackError);
      }
    }

    console.error('Error en PATCH /visitas/:id:', error);

    return res.status(500).json({
      error: 'Error interno del servidor',
      detalle: process.env.NODE_ENV === 'development'
        ? error.message
        : 'Ocurrió un error al actualizar la visita. Por favor contacte al administrador'
    });
  }
}); */
// 🔹 Endpoint PUT para actualizar una visita
// 🔹 Endpoint PUT para actualizar una visita
router.patch("/visitas/:id", async (req, res) => {
  const { id } = req.params;
  const {
    cedula,
    nombre,
    apellido,
    empresa,
    area,
    elementos_ingresa,
    autoriza_ingreso,
    placa,
    visita_carnet,
    carnet, // ← también aceptar 'carnet' por compatibilidad
  } = req.body;

  try {
    const pool = req.pool;

    // 1. Primero obtener el persona_id de la visita
    const visitaResult = await pool.request()
      .input('id', id)
      .query('SELECT persona_id FROM visitas WHERE id = @id');

    if (visitaResult.recordset.length === 0) {
      return res.status(404).json({ message: "Visita no encontrada" });
    }

    const personaId = visitaResult.recordset[0].persona_id;

    // 2. Actualizar la tabla PERSONAS
    await pool.request()
      .input('id', personaId)
      .input('cedula', cedula)
      .input('nombre', nombre)
      .input('apellido', apellido)
      .input('empresa', empresa)
      .query(`
        UPDATE personas 
        SET cedula = @cedula, nombre = @nombre, apellido = @apellido, empresa = @empresa 
        WHERE id = @id
      `);

    // 3. Actualizar la tabla VISITAS
    // Usar visita_carnet si está disponible, sino carnet (igual que en POST)
    const carnetVisita = visita_carnet || carnet || null;

    const sql = `
      UPDATE visitas
      SET 
        area = @area,
        elementos_ingresa = @elementos_ingresa,
        autoriza_ingreso = @autoriza_ingreso,
        placa = @placa,
        carnet = @carnet,  -- ← Columna correcta: 'carnet' no 'visita_carnet'
      WHERE id = @id;
    `;

    const request = pool.request();
    request.input('area', area);
    request.input('elementos_ingresa', elementos_ingresa);
    request.input('autoriza_ingreso', autoriza_ingreso);
    request.input('placa', placa);
    request.input('carnet', carnetVisita); // ← Nombre correcto de columna
    request.input('id', id);

    const result = await request.query(sql);

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ message: "Visita no encontrada" });
    }

    res.json({
      message: "Visita actualizada correctamente",
      updated: {
        persona: { cedula, nombre, apellido, empresa },
        visita: { area, elementos_ingresa, autoriza_ingreso, placa, carnet: carnetVisita }
      }
    });
  } catch (error) {
    console.error('Error en PATCH /visitas/:id:', error);
    res.status(500).json({
      message: "Error al actualizar la visita",
      error: error.message
    });
  }
});



// 6. Borrar visita
router.delete('/visitas/:visita_id', async (req, res) => {
  try {
    const { visita_id } = req.params;
    const pool = req.pool;

    // 1. Obtener información de la visita y contar registros asociados
    const visitaInfo = await pool.request()
      .input('visitaIdParam', visita_id)  // Cambiado el nombre del parámetro
      .query(`
        SELECT v.persona_id, 
               (SELECT COUNT(*) FROM visitas WHERE persona_id = v.persona_id) as total_visitas
        FROM visitas v
        WHERE v.id = @visitaIdParam
      `);

    if (visitaInfo.recordset.length === 0) {
      return res.status(404).json({ error: 'Visita no encontrada' });
    }

    const { persona_id, total_visitas } = visitaInfo.recordset[0];

    // 2. Iniciar transacción
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      const request = new sql.Request(transaction);

      // 3. Eliminar registros relacionados (ARL y EPS de esta visita)
      // Primero necesitamos encontrar los IDs de ARL y EPS asociados a esta visita
      const relacionados = await request
        .input('visitaIdParam2', visita_id)  // Cambiado el nombre del parámetro
        .query(`
          SELECT a.id as arl_id, e.id as eps_id
          FROM visitas v
          LEFT JOIN arl a ON a.persona_id = v.persona_id 
            AND a.id = (SELECT TOP 1 id FROM arl WHERE persona_id = v.persona_id ORDER BY id DESC)
          LEFT JOIN eps e ON e.persona_id = v.persona_id 
            AND e.id = (SELECT TOP 1 id FROM eps WHERE persona_id = v.persona_id ORDER BY id DESC)
          WHERE v.id = @visitaIdParam2
        `);

      const { arl_id, eps_id } = relacionados.recordset[0] || {};

      // 4. Lógica de eliminación
      if (total_visitas === 1) {
        // Caso 1: Es el único registro - Eliminar todo
        if (arl_id) await request.input('arlIdParam', arl_id).query('DELETE FROM arl WHERE id = @arlIdParam');
        if (eps_id) await request.input('epsIdParam', eps_id).query('DELETE FROM eps WHERE id = @epsIdParam');
        await request.input('personaIdParam', persona_id).query('DELETE FROM visitas WHERE persona_id = @personaIdParam');
        await request.input('personaIdParam2', persona_id).query('DELETE FROM personas WHERE id = @personaIdParam2');
      } else {
        // Caso 2: Hay múltiples registros - Solo eliminar esta visita y sus ARL/EPS asociados
        await request.input('visitaIdParam3', visita_id).query('DELETE FROM visitas WHERE id = @visitaIdParam3');

        // Eliminar ARL y EPS específicos si existen
        if (arl_id) await request.input('arlIdParam2', arl_id).query('DELETE FROM arl WHERE id = @arlIdParam2');
        if (eps_id) await request.input('epsIdParam2', eps_id).query('DELETE FROM eps WHERE id = @epsIdParam2');
      }

      // 5. Confirmar transacción
      await transaction.commit();
      res.json({
        success: true,
        message: total_visitas === 1
          ? 'Persona y todos sus registros eliminados'
          : 'Visita eliminada',
        detalles: {
          datosAdicionalesEliminados: total_visitas === 1,
          personaEliminada: total_visitas === 1
        }
      });

    } catch (error) {
      // Si hay error, revertir transacción
      await transaction.rollback();
      throw error;
    }

  } catch (error) {
    console.error('❌ Error en DELETE /visitas/:visita_id:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// 7. Crear/actualizar ARL y EPS para persona
router.post('/visitas/arl_e', validarARLEPS, manejarErrores, async (req, res) => {
  const { cedula, arl_entidad, arl_mes_vigencia, eps_entidad, eps_mes_vigencia } = req.body;
  if (!isDateInCurrentMonth(arl_mes_vigencia) || !isDateInCurrentMonth(eps_mes_vigencia))
    return res.status(400).json({ error: 'ARL/EPS deben ser vigentes' });

  try {
    const pool = req.pool;
    const personaRes = await pool.request().input('cedula', cedula).query('SELECT id FROM personas WHERE cedula = @cedula');
    if (personaRes.recordset.length === 0) return res.status(404).json({ error: 'Persona no encontrada' });
    const personaId = personaRes.recordset[0].id;

    // Upsert ARL
    const arlCheck = await pool.request()
      .input('persona_id', personaId)
      .input('mes_vigencia', formatDateToSQL(arl_mes_vigencia))
      .query('SELECT * FROM arl WHERE persona_id = @persona_id AND mes_vigencia = @mes_vigencia');
    if (arlCheck.recordset.length > 0) {
      await pool.request()
        .input('entidad', arl_entidad)
        .input('persona_id', personaId)
        .input('mes_vigencia', formatDateToSQL(arl_mes_vigencia))
        .query('UPDATE arl SET entidad = @entidad WHERE persona_id = @persona_id AND mes_vigencia = @mes_vigencia');
    } else {
      await pool.request()
        .input('persona_id', personaId)
        .input('entidad', arl_entidad)
        .input('mes_vigencia', formatDateToSQL(arl_mes_vigencia))
        .query('INSERT INTO arl (persona_id, entidad, mes_vigencia) VALUES (@persona_id, @entidad, @mes_vigencia)');
    }

    // Upsert EPS with fallback for date column
    try {
      const epsCheck = await pool.request()
        .input('persona_id', personaId)
        .input('mes_vigencia', formatDateToSQL(eps_mes_vigencia))
        .query('SELECT * FROM eps WHERE persona_id = @persona_id AND mes_vigencia = @mes_vigencia');
      if (epsCheck.recordset.length > 0) {
        await pool.request()
          .input('entidad', eps_entidad)
          .input('persona_id', personaId)
          .input('mes_vigencia', formatDateToSQL(eps_mes_vigencia))
          .query('UPDATE eps SET entidad = @entidad WHERE persona_id = @persona_id AND mes_vigencia = @mes_vigencia');
      } else {
        await pool.request()
          .input('persona_id', personaId)
          .input('entidad', eps_entidad)
          .input('mes_vigencia', formatDateToSQL(eps_mes_vigencia))
          .query('INSERT INTO eps (persona_id, entidad, mes_vigencia) VALUES (@persona_id, @entidad, @mes_vigencia)');
      }
    } catch {
      const epsCheck = await pool.request()
        .input('persona_id', personaId)
        .input('fecha_vencimiento', formatDateToSQL(eps_mes_vigencia))
        .query('SELECT * FROM eps WHERE persona_id = @persona_id AND fecha_vencimiento = @fecha_vencimiento');
      if (epsCheck.recordset.length > 0) {
        await pool.request()
          .input('entidad', eps_entidad)
          .input('persona_id', personaId)
          .input('fecha_vencimiento', formatDateToSQL(eps_mes_vigencia))
          .query('UPDATE eps SET entidad = @entidad WHERE persona_id = @persona_id AND fecha_vencimiento = @fecha_vencimiento');
      } else {
        await pool.request()
          .input('persona_id', personaId)
          .input('entidad', eps_entidad)
          .input('fecha_vencimiento', formatDateToSQL(eps_mes_vigencia))
          .query('INSERT INTO eps (persona_id, entidad, fecha_vencimiento) VALUES (@persona_id, @entidad, @fecha_vencimiento)');
      }
    }
    res.json({ ok: true, message: 'ARL y EPS actualizados' });
  } catch (error) {
    console.error('Error actualizando ARL/EPS:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});
////Para hora de salida
/* router.patch('/visitas/:id/salida', async (req, res) => {
  try {
    const pool = req.pool;
    const { id } = req.params;
    const { hora_salida } = req.body;

    if (!hora_salida) {
      return res.status(400).json({ error: 'hora_salida es requerida' });
    }

    // Verificar si existe
    let result = await pool.request()
      .input('id', sql.Int, id)
      .query('SELECT * FROM visitas WHERE id = @id');

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Registro no encontrado' });
    }

    await pool.request()
      .input('id', sql.Int, id)
      .input('hora_salida', sql.DateTime, hora_salida)
      .query('UPDATE visitas SET hora_salida = @hora_salida WHERE id = @id');

    // Devolver registro actualizado
    let updated = await pool.request()
      .input('id', sql.Int, id)
      .query(`
        SELECT 
          r.id,
          CONVERT(VARCHAR(19), r.hora_ingreso, 126) AS hora_ingreso,
          CONVERT(VARCHAR(19), r.hora_salida, 126) AS hora_salida
        FROM visitas r
        JOIN personas e ON r.persona_id = e.id
        WHERE r.id = @id
      `);

    res.json({ success: true, data: updated.recordset[0] });
  } catch (err) {
    console.error('Error en PATCH /visitas/:id/salida', err);
    res.status(500).json({ error: 'Error al actualizar hora_salida' });
  }
}); */

router.patch('/visitas/:id/salida', async (req, res) => {
  try {
    const pool = req.pool;
    const { id } = req.params;
    const { hora_salida } = req.body;

    if (!hora_salida) {
      return res.status(400).json({ error: 'hora_salida es requerida' });
    }

    // Convertir la hora local a UTC
    const horaSalidaLocal = new Date(hora_salida);
    const horaSalidaUTC = horaSalidaLocal.toISOString();

    // Verificar si existe
    let result = await pool.request()
      .input('id', sql.Int, id)
      .query('SELECT * FROM visitas WHERE id = @id');

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Registro no encontrado' });
    }

    await pool.request()
  .input('id', sql.Int, id)
  .input('hora_salida', sql.VarChar(19), hora_salida)
  .query('UPDATE visitas SET hora_salida = @hora_salida WHERE id = @id');

    // Devolver registro actualizado
    let updated = await pool.request()
      .input('id', sql.Int, id)
      .query(`
        SELECT 
          r.id,
          CONVERT(VARCHAR(19), r.hora_ingreso, 126) AS hora_ingreso,
          CONVERT(VARCHAR(19), r.hora_salida, 126) AS hora_salida
        FROM visitas r
        WHERE r.id = @id
      `);

    res.json({ success: true, data: updated.recordset[0] });
  } catch (err) {
    console.error('Error en PATCH /visitas/:id/salida', err);
    res.status(500).json({ error: 'Error al actualizar hora_salida' });
  }
});





module.exports = router;

