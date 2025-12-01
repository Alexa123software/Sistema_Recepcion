const moment = require('moment');
const express = require('express');
const sql = require('mssql');
const cors = require('cors');
const app = express();

// 1. Configuración mejorada de CORS
app.use(cors({
  origin: ['http://localhost:3000' ],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  credentials: true,
  preflightContinue: false,
  optionsSuccessStatus: 204
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 2. Configuración robusta de SQL Server
const sqlConfig = {
  server: 'localhost',
  database: 'bdpru',
  options: {
    encrypt: false,
    trustServerCertificate: true
  },
  authentication: {
    type: 'default',
    options: {
      userName: 'pruebas',
      password: 'pruebas'
    }
  },
  port: 1433, // 👈 IMPORTANTE: indicar el puerto
  pool: {
    max: 10,
    min: 1,
    idleTimeoutMillis: 30000,
    acquireTimeoutMillis: 60000
  }
};


// 3. Manejo mejorado de la conexión SQL
let pool;
let retryCount = 0;
const maxRetries = 3;

async function connectToDatabase() {
  try {
    pool = await new sql.ConnectionPool(sqlConfig).connect();
    console.log('✅ Conectado a SQL Server');
    
    // Heartbeat para mantener la conexión activa
    setInterval(async () => {
      try {
        await pool.request().query('SELECT 1');
      } catch (err) {
        console.error('❌ Error en heartbeat SQL:', err.message);
      }
    }, 30000);
    
    return pool;
  } catch (err) {
    console.error(`❌ Error de conexión (intento ${retryCount + 1}/${maxRetries}):`, err.message);
    
    if (retryCount < maxRetries) {
      retryCount++;
      await new Promise(resolve => setTimeout(resolve, 5000));
      return connectToDatabase();
    } else {
      throw new Error('No se pudo conectar a SQL Server después de varios intentos');
    }
  }
}

// 4. Middleware de conexión mejorado
app.use(async (req, res, next) => {
  try {
    if (!pool || !pool.connected) {
      pool = await connectToDatabase();
    }
    
    // Verificar conexión activa
    await pool.request().query('SELECT 1');
    req.pool = pool;
    next();
  } catch (err) {
    console.error('❌ Error en middleware de conexión:', err.message);
    res.status(503).json({ 
      error: 'Servicio no disponible temporalmente',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});

// 5. Routers
const registrosRouter = require('./routes/registros');
const visitasRouter = require('./routes/visitas');


app.use('/registros', registrosRouter);
app.use('/', visitasRouter);

// 6. Health Check Endpoint
app.get('/health', async (req, res) => {
  try {
    await req.pool.request().query('SELECT 1');
    res.json({
      status: 'healthy',
      database: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({
      status: 'unhealthy',
      database: 'disconnected',
      error: err.message
    });
  }
});

app.get('/', (req, res) => {
  res.json({
    status: 'API funcionando',
    message: 'Bienvenido al sistema de registro',
    timestamp: new Date().toISOString()
  });
});

// 7. Manejo de errores mejorado
app.use((err, req, res, next) => {
  console.error('🔥 Error global:', {
    message: err.message,
    stack: err.stack,
    timestamp: new Date().toISOString()
  });
  
  res.status(500).json({
    error: 'Error interno del servidor',
    ...(process.env.NODE_ENV === 'development' && {
      details: err.message,
      stack: err.stack
    })
  });
});

// 8. Inicio del servidor con manejo de errores
const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectToDatabase();
    
    const server = app.listen(PORT, () => {
      console.log(`🚀 Servidor backend en http://localhost:${PORT}`);
    });

    // Manejo de cierre adecuado
    process.on('SIGTERM', () => {
      console.log('🛑 Recibido SIGTERM. Cerrando servidor...');
      server.close(() => {
        pool.close().then(() => {
          console.log('✅ Servidor y conexión a BD cerrados correctamente');
          process.exit(0);
        });
      });
    });

    process.on('SIGINT', () => {
      console.log('🛑 Recibido SIGINT. Cerrando servidor...');
      server.close(() => {
        pool.close().then(() => {
          console.log('✅ Servidor y conexión a BD cerrados correctamente');
          process.exit(0);
        });
      });
    });

    process.on('unhandledRejection', (err) => {
      console.error('⚠️ unhandledRejection:', err.message);
    });

    process.on('uncaughtException', (err) => {
      console.error('⚠️ uncaughtException:', err.message);
      process.exit(1);
    });

  } catch (err) {
    console.error('❌ No se pudo iniciar el servidor:', err.message);
    process.exit(1);
  }
}

startServer();