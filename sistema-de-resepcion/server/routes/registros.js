const express = require('express');
const router = express.Router();
const sql = require('mssql');

// ✅ Validación de campos obligatorios para registros
const validarRegistro = (req, res, next) => {
  const { nombre, hora_ingreso } = req.body;
  if (!nombre || !hora_ingreso) {
    return res.status(400).json({ error: 'nombre y hora_ingreso son obligatorios' });
  }
  next();
};

// ✅ Formatear fecha a SQL sin alterar la hora
function formatToSQLDateTimeString(dateString) {
  if (!dateString) return null;
  // Tomamos la fecha tal cual viene, sin convertir a UTC
  const date = new Date(dateString);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return  `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

// ✅ Crear registro
router.post('/', validarRegistro, async (req, res) => {
  try {
    const { nombre, placa, hora_ingreso, hora_salida } = req.body;
    const pool = req.pool;

    // 🔧 Convertir fechas al formato SQL sin alterar la hora
    const horaIngresoSQL = formatToSQLDateTimeString(hora_ingreso);
    const horaSalidaSQL = hora_salida ? formatToSQLDateTimeString(hora_salida) : null;

    // 1️⃣ Buscar empleado
    let empleado = await pool.request()
      .input('nombre', sql.VarChar, nombre)
      .input('placa', sql.VarChar, placa || null)
      .query(`
        SELECT id FROM empleados
        WHERE nombre = @nombre AND (@placa IS NULL OR placa = @placa)
      `);

    let empleadoId;
    // 2️⃣ Si no existe → crear
    if (empleado.recordset.length === 0) {
      const nuevoEmpleado = await pool.request()
        .input('nombre', sql.VarChar, nombre)
        .input('placa', sql.VarChar, placa || null)
        .query(`
          INSERT INTO empleados (nombre, placa, created_at)
          OUTPUT INSERTED.id
          VALUES (@nombre, @placa, GETDATE())
        `);
      empleadoId = nuevoEmpleado.recordset[0].id;
    } else {
      empleadoId = empleado.recordset[0].id;
    }

    // 3️⃣ Verificar si existe registro abierto
    const registroAbierto = await pool.request()
      .input('empleado_id', sql.Int, empleadoId)
      .query(`
        SELECT id FROM registros
        WHERE empleado_id = @empleado_id AND hora_salida IS NULL
      `);

    if (registroAbierto.recordset.length > 0) {
      return res.status(400).json({
        error: 'El empleado tiene un registro pendiente de salida'
      });
    }

    // 4️⃣ Insertar registro
    const result = await pool.request()
      .input('empleado_id', sql.Int, empleadoId)
      .input('hora_ingreso', sql.VarChar, horaIngresoSQL)
      .input('hora_salida', sql.VarChar, horaSalidaSQL)
      .input('placa', sql.VarChar, placa || null)
      .query(`
        INSERT INTO registros (empleado_id, hora_ingreso, hora_salida, r.placa, created_at)
        OUTPUT INSERTED.id
        VALUES (@empleado_id, @hora_ingreso, @hora_salida, @placa, GETDATE())
      `);

    const nuevoId = result.recordset[0].id;

    // Consultar el registro insertado con datos del empleado y placa particular
    const nuevo = await pool.request()
      .input('id', sql.Int, nuevoId)
      .query(`
        SELECT r.id, r.hora_ingreso, r.hora_salida, r.placa, r.created_at,
               e.id AS empleado_id, e.nombre
        FROM registros r
        INNER JOIN empleados e ON r.empleado_id = e.id
        WHERE r.id = @id
      `);

    res.status(201).json(nuevo.recordset[0]);

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al crear registro' });
  }
});


// Listar todos los registros con datos del empleado
/* router.get('/', async (req, res) => {
  try {
    const pool = req.pool;
    const result = await pool.request().query(`
      SELECT r.id, r.hora_ingreso, r.hora_salida, r.placa, r.created_at,
             e.id AS empleado_id, e.nombre
      FROM registros r
      INNER JOIN empleados e ON r.empleado_id = e.id
      ORDER BY r.id DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener registros' });
  }
}); */

router.get('/', async (req, res) => {
  try {
    const pool = req.pool;
    const result = await pool.request().query(`
      SELECT 
        r.id, 
        CONVERT(varchar, r.hora_ingreso, 126) as hora_ingreso,
        CONVERT(varchar, r.hora_salida, 126) as hora_salida,
        r.placa, 
        r.created_at,
        e.id AS empleado_id, 
        e.nombre
      FROM registros r
      INNER JOIN empleados e ON r.empleado_id = e.id
      ORDER BY r.id DESC
    `);
    
    // Formatear consistentemente en JavaScript
    const formattedRecords = result.recordset.map(record => ({
      ...record,
      hora_ingreso: formatDateTime(record.hora_ingreso),
      hora_salida: formatDateTime(record.hora_salida)
    }));
    
    res.json(formattedRecords);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener registros' });
  }
});

// Función auxiliar para formatear consistentemente
function formatDateTime(dateTimeString) {
  if (!dateTimeString) return null;
  
  // Remover milisegundos si existen
  return dateTimeString.replace(/\.\d{3}/, '');
}
// Obtener registros de un empleado específico
router.get('/empleado/:empleado_id', async (req, res) => {
  try {
    const { empleado_id } = req.params;
    const pool = req.pool;
    const result = await pool.request()
      .input('empleado_id', sql.Int, empleado_id)
      .query(`
        SELECT r.id, r.hora_ingreso, r.hora_salida, r.placa, r.created_at,
               e.id AS empleado_id, e.nombre, e.placa
        FROM registros r
        INNER JOIN empleados e ON r.empleado_id = e.id
        WHERE r.empleado_id = @empleado_id
        ORDER BY r.id DESC
      `);

    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener registros del empleado' });
  }
});

// Actualizar un registro
/* router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { hora_ingreso, hora_salida } = req.body;
    const pool = req.pool;

    await pool.request()
      .input('id', sql.Int, id)
      .input('hora_ingreso', sql.DateTime, hora_ingreso || null)
      .input('hora_salida', sql.DateTime, hora_salida || null)
      .query(`
        UPDATE registros
        SET hora_ingreso = @hora_ingreso,
            hora_salida = @hora_salida
        WHERE id = @id
      `);

    const actualizado = await pool.request()
      .input('id', sql.Int, id)
      .query(`
        SELECT r.id, r.hora_ingreso, r.hora_salida, r.placa, r.created_at,
               e.id AS empleado_id, e.nombre
        FROM registros r
        INNER JOIN empleados e ON r.empleado_id = e.id
        WHERE r.id = @id
      `);

    res.json(actualizado.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar registro' });
  }
}); */

// En tu API route de actualización
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, placa, hora_ingreso, hora_salida } = req.body;
    
    const pool = req.pool;
    await pool.request()
      .input('nombre', sql.VarChar, nombre)
      .input('placa', sql.VarChar, placa)
      .input('hora_ingreso', sql.DateTime, hora_ingreso)
      .input('hora_salida', sql.DateTime, hora_salida)
      .query(`
        UPDATE registros 
        SET nombre = @nombre, 
            placa = @placa, 
            hora_ingreso = @hora_ingreso, 
            hora_salida = @hora_salida 
        WHERE id = @id
      `);
    
    res.json({ message: 'Registro actualizado correctamente' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar registro' });
  }
});
router.patch('/:id/salida', async (req, res) => {
  try {
    const pool = req.pool;
    const { id } = req.params;

    // Buscar registro
    let result = await pool.request()
      .input('id', sql.Int, id)
      .query('SELECT * FROM registros WHERE id = @id');
    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Registro no encontrado' });
    }

    // Actualizar hora_salida con segundos en 00
    await pool.request()
      .input('id', sql.Int, id)
      .query(`
        UPDATE registros
        SET hora_salida = DATEADD(SECOND, -DATEPART(SECOND, GETDATE()), GETDATE())
        WHERE id = @id
      `);

    // Consultar registro actualizado
    let updated = await pool.request()
      .input('id', sql.Int, id)
      .query(`
        SELECT 
          r.id,
          CONVERT(VARCHAR(19), r.hora_ingreso, 126) AS hora_ingreso,
          CONVERT(VARCHAR(19), r.hora_salida, 126) AS hora_salida,
          e.nombre,
          r.placa
        FROM registros r
        JOIN empleados e ON r.empleado_id = e.id
        WHERE r.id = @id
      `);

    res.json(updated.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al actualizar hora_salida' });
  }
});


// Eliminar registro

// Eliminar un registro
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const pool = req.pool;
    const result = await pool.request()
      .input('id', sql.Int, id)
      .query('DELETE FROM registros WHERE id = @id');

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Registro no encontrado' });
    }

    res.json({ message: 'Registro eliminado exitosamente' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al eliminar registro' });
  }
});

module.exports = router;