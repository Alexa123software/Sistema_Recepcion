import React, { useState, useEffect, useMemo } from 'react';
import { Alert, Button, IconButton, Snackbar } from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import { faCarAlt, faClock, faFileCircleXmark, faFileExcel, faMagnifyingGlass, faPeopleLine, faPlus, faUserClock } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import ModalGestionVisitas from '../components/modals/ModalGestionVisitas';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import axios from 'axios';
import dayjs from 'dayjs';
import DeleteRegistros from '../../registroEmpleados/components/modals/DeleteRegistros';
import { InformeExcel } from '../../util/InformeExcel';
import { formatearHoraIngresoUTC } from '../../util/utilis';

const api = axios.create({ baseURL: 'http://localhost:5000' });

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true };
  }
  componentDidCatch(error, errorInfo) {
    console.error('Error capturado:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return <div className='flex justify-center items-center'><h1 className='font-extrabold text-blue-600 text-2xl'>Algo salió mal en el módulo de visitas.Refresca la pagina porfavor</h1></div>;
    }
    return this.props.children;
  }
}

const VisitasModule = () => {
  const [visitas, setVisitas] = useState({ data: [] });
  const [loading, setLoading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [openModal, setOpenModal] = useState(false);
  const [visitaEditar, setVisitaEditar] = useState(null);
  const [filtro, setFiltro] = useState('todos');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [searchItem, setsearchItem] = useState('');

  const showSnackbar = (message, severity = 'success') => {
    setSnackbar({ open: true, message, severity });
  };
  const handleCloseSnackbar = () => setSnackbar({ ...snackbar, open: false });

  const fetchVisitas = async () => {
    try {
      setLoading(true);
      const response = await api.get('/visitas');
      const datosConId = (response.data?.data || []).map(item => ({
        ...item,
        id: item.id || item.visita_id
      }));
      setVisitas({ data: datosConId });
    } catch (error) {
      console.error('Error:', error.response?.data || error.message);
      showSnackbar('Error al cargar visitas', 'error');
    } finally {
      setLoading(false);
    }
  };
  ////Use effect para ejecutar fetch cuando se monta la aplicacion
  useEffect(() => {
    fetchVisitas();
  }, []);
  ///Funcion para abrir modal para registrar visita
  const handleOpenModal = () => {
    setVisitaEditar(null);
    setOpenModal(true);
  };
  ////Funcion para abrir modal para editar visita
  const handleOpenModalEditar = (fila) => {
    setVisitaEditar(fila);
    setOpenModal(true);
  };
  //Funcion para cerrar el modal de la visita
  const handleCloseModal = () => {
    setOpenModal(false);
    setVisitaEditar(null);
    fetchVisitas();
  };
  ////Funcion para abrir el modal para confirmar eliminacion visita
  const handleDelete = (id) => {
    setDeleteId(id);
    setConfirmOpen(true);
  };
  ////Ffuncion para eliminar
  const confirmDelete = async () => {
    try {
      setDeleteLoading(true);
      const response = await api.delete(`/visitas/${deleteId}`);
      if (response.data.success) {
        showSnackbar(
          response.data.message ||
          (response.data.detalles?.datosAdicionalesEliminados
            ? 'Visita y todos los datos relacionados eliminados'
            : 'Visita eliminada'),
          'success'
        );
        fetchVisitas();
      } else {
        showSnackbar(response.data.error || 'Error al eliminar el registro', 'error');
      }
    } catch (err) {
      console.error('Error completo:', err);
      const errorMessage = err.response?.data?.error ||
        err.response?.data?.message ||
        'Error al eliminar el registro';
      showSnackbar(errorMessage, 'error');
    } finally {
      setDeleteLoading(false);
      setConfirmOpen(false);
      setDeleteId(null);
    }
  };
  ////Funcion para registrar Salida
  /* const handleRegistrarSalida = async (id) => {
    try {
      setLoading(true);
      await api.patch(`/visitas/${id}/salida`, {
        hora_salida: dayjs().toISOString()
      });
      showSnackbar('Hora de salida registrada');
      fetchVisitas();
    } catch (error) {
      showSnackbar('Error al registrar salida', 'error');
      console.error(error);
    } finally {
      setLoading(false);
    }
  }; */
const handleRegistrarSalida = async (id) => {
  try {
    setLoading(true);

    // ✅ Genera la hora local en formato YYYY-MM-DDTHH:mm:00
    const horaSalida = dayjs().format("YYYY-MM-DDTHH:mm:00");

    await api.patch(`/visitas/${id}/salida`, {
      hora_salida: horaSalida
    });

    showSnackbar('Hora de salida registrada');
    fetchVisitas();
  } catch (error) {
    showSnackbar('Error al registrar salida', 'error');
    console.error(error);
  } finally {
    setLoading(false);
  }
};


  // columnas fijas
  const columns = useMemo(() => [
    { field: 'cedula', headerName: 'Cédula', flex: 1.5 },
    { field: 'nombre', headerName: 'Nombre', flex: 1.5 },
    { field: 'apellido', headerName: 'Apellido', flex: 1.5 },
    { field: 'empresa', headerName: 'Empresa', flex: 1 },
    { field: 'area', headerName: 'Área', flex: 1 },
    { field: 'elementos_ingresa', headerName: 'Elementos', flex: 1 },
    { field: 'autoriza_ingreso', headerName: 'Autorizador', flex: 1 },
    { field: 'placa', headerName: 'Placa', flex: 1 },
    { field: 'visita_carnet', headerName: 'Carnet', flex: 1 },
    {
      field: 'hora_ingreso',
      headerName: 'Hora Ingreso',
      flex: 2.4,
      renderCell: (params) =>
        params.value ? <span>{formatearHoraIngresoUTC(params.value)}</span> : null
    },
    {
      field: 'hora_salida',
      headerName: 'Hora Salida',
      flex: 2.2,
       renderCell: (params) =>
         params.value ? <span>{formatearHoraIngresoUTC(params.value)}</span> : null
    },
    {
      field: 'acciones',
      headerName: 'Acciones',
      flex: 2.5,
      sortable: false,
      headerAlign: 'center',
      align: 'center',
      renderCell: (params) => {
        const rowId = params.row.id;
        return (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
            <IconButton color="primary" size="small" onClick={() => handleOpenModalEditar(params.row)} title="Editar Visita">
              <EditIcon />
            </IconButton>
            <IconButton color="error" size="small" onClick={() => handleDelete(rowId)} title="Eliminar Visita">
              <DeleteIcon />
            </IconButton>
            {!params.row.hora_salida && (
              <Button
                variant="contained"
                color="success"
                size="small"
                onClick={() => handleRegistrarSalida(rowId)}
                title="Registrar salida"
              >
                Salida
              </Button>
            )}
          </div>
        )
      }
    }
  ], []);

  // Filtrado memorizado
  const registrosFiltrados = useMemo(() => {
    switch (filtro) {
      case 'vehiculos': return visitas.data.filter(r => r.placa);
      case 'ingreso': return visitas.data.filter(r => !!r.hora_ingreso);
      case 'pendienteSalida': return visitas.data.filter(r => r.hora_salida === null);
      case 'empleados': return visitas.data;
      default: return visitas.data;
    }
  }, [filtro, visitas.data]);

  // registros filtrados con formato en horas
/*   const registrosFormateados = useMemo(() => {
    return registrosFiltrados.map(({ hora_ingreso, hora_salida, ...rest }) => ({
      ...rest,
      hora_ingreso: hora_ingreso
        ? dayjs(hora_ingreso).format("YYYY-MM-DD h:mm a")
        : null,
      hora_salida: hora_salida
        ? dayjs(hora_salida).format("YYYY-MM-DD h:mm a")
        : null,

    }));
  }, [registrosFiltrados]);
 */

  const registrosFormateados = useMemo(() => {
  const search = searchItem.toLowerCase().trim();

  // Caso 1: si no hay búsqueda → mostrar todos
  if (!search) {
    return registrosFiltrados.map(({ hora_ingreso, hora_salida, ...rest }) => ({
      ...rest,
      hora_ingreso: hora_ingreso
        ? dayjs(hora_ingreso).format("YYYY-MM-DD h:mm a")
        : null,
      hora_salida: hora_salida
        ? dayjs(hora_salida).format("YYYY-MM-DD h:mm a")
        : null,
    }));
  }

  // Caso 2: si hay búsqueda → filtrar coincidencias
  const filtrados = registrosFiltrados.filter((item) => {
    const nombre = item.nombre?.toLowerCase() || "";
    const cedula = item.cedula?.toString() || "";
    return nombre.includes(search) || cedula.includes(search);
  });

  // Tomar solo el de mayor id
  let resultado = [];
  if (filtrados.length > 0) {
    const maxId = Math.max(...filtrados.map((item) => item.id));
    resultado = filtrados.filter((item) => item.id === maxId);
  }

  // Formatear horas
  return resultado.map(({ hora_ingreso, hora_salida, ...rest }) => ({
    ...rest,
    hora_ingreso: hora_ingreso
      ? dayjs(hora_ingreso).format("YYYY-MM-DD h:mm a")
      : null,
    hora_salida: hora_salida
      ? dayjs(hora_salida).format("YYYY-MM-DD h:mm a")
      : null,
  }));
}, [registrosFiltrados, searchItem]);


  const handleDownload = async () => {
    const result = await InformeExcel(visitas.data, {
      titulo: 'Informe de visitas',
      nombreArchivo: 'informe-visitas',
      columnas: [
        { header: 'Cédula', key: 'cedula', width: 18 },
        { header: 'Nombre', key: 'nombre', width: 20 },
        { header: 'Apellido', key: 'apellido', width: 20 },
        { header: 'Empresa', key: 'empresa', width: 20 },
        { header: 'Área', key: 'area', width: 15 },
        { header: 'Elementos que Ingresa', key: 'elementos_ingresa', width: 25 },
        { header: 'Autoriza Ingreso', key: 'autoriza_ingreso', width: 20 },
        { header: 'Placa', key: 'placa', width: 15 },
        { header: 'Carnet', key: 'visita_carnet', width: 15 },
        { header: 'Hora Ingreso', key: 'hora_ingreso', tipo: 'fecha', width: 22 },
        { header: 'Hora Salida', key: 'hora_salida', tipo: 'fecha', width: 22 },
      ]
    });

    if (result?.error) {
      showSnackbar(result.error, 'info');
    } else {
      showSnackbar('Archivo descargado con éxito', 'success');
    }
  };

  return (
    <ErrorBoundary>
      <div style={{ padding: 24 }}>
        <h1 style={{ textAlign: 'center', marginBottom: 24, background: 'linear-gradient(to right, #b30059, #ff99cc)', WebkitBackgroundClip: 'text', color: 'transparent', fontWeight: 'bold', fontSize: '2.5rem' }}>
          Sistema de Registro de Visitas
        </h1>

        <div className='flex mb-2'>
          <div className='flex w-full'>
            <div className='flex w-[50%]'>
            <div className="relative w-full ">
              <input
                type="text"
                placeholder="Buscar por nombre o cédula"
                 value={searchItem}
                  onChange={(e) => setsearchItem(e.target.value)}
                className="flex w-full bg-slate-100 border border-gray-300 rounded-lg shadow-lg hover:scale-105 transition-transform pr-10 focus:outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500"
              />
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                className="absolute right-3 top-1/3 transform -translate-y-1/2 text-green-400"
              />

            </div>
            </div>
          </div>
          <div className='w-full flex ml-auto justify-end items-end'>
            {visitas.data.length > 0 && (
              <button
                onClick={handleDownload}
                className="bg-gradient-to-r from-[#3dee4b] to-[#bef2ce] text-white px-5 py-2 rounded-lg shadow-lg hover:scale-105 transition-transform flex items-center gap-2"
              >
                Descargar
                <FontAwesomeIcon
                  icon={faFileExcel}
                  className="text-whithe text-xl "
                />
              </button>
            )}
            <button
              onClick={handleOpenModal}
              className='ml-2 bg-gradient-to-r from-[#b30059] to-[#ff99cc] text-white px-5 py-2 rounded-lg shadow-lg hover:scale-105 transition-transform flex items-center'
            >
              <FontAwesomeIcon icon={faPlus} className='mr-2' />
              Nuevo Registro
            </button>
          </div>
        </div>

        {visitas.data.length > 0 ? (
          <>
            {/* cards resumen */}
            <div className='w-full mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 bg-slate-200 p-4 rounded-md'>
              {[
               /*  { filtro: 'empleados', icon: faPeopleLine, label: 'Número Visitantes', count: visitas.data.length }, */
                { filtro: 'vehiculos', icon: faCarAlt, label: 'Número vehículos', count: visitas.data.filter(r => r.placa).length },
                { filtro: 'ingreso', icon: faClock, label: 'Hora ingreso', count: visitas.data.filter(r => !!r.hora_ingreso).length },
                { filtro: 'pendienteSalida', icon: faUserClock, label: 'Pendiente salida', count: visitas.data.filter(r => r.hora_salida === null).length }
              ].map((item, index) => (
                <div
                  key={index}
                  onClick={() => setFiltro(item.filtro)}
                  className={`cursor-pointer shadow-lg p-3 ${filtro === item.filtro ? 'bg-green-100' : 'bg-white'} rounded flex items-center justify-between hover:scale-105 transition-transform`}
                >
                  <span className="text-gray-700 font-medium">{item.label}</span>
                  <div className="flex items-center gap-x-2">
                    <FontAwesomeIcon icon={item.icon} className="text-pink-500 text-xl" />
                    <div className='bg-green-400 flex justify-center items-center rounded-full h-8 min-w-[2rem] px-2'>
                      <span className='text-white text-sm'>{item.count}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <DataGrid
              rows={registrosFormateados}
              columns={columns}
              pageSize={5}
              rowsPerPageOptions={[5, 10, 20]}
              loading={loading}
              getRowId={(row) => row.id}
              disableSelectionOnClick
            />
          </>
        ) : (
          <div className='flex justify-center items-center bg-slate-100'>
            <div className='w-full p-2 mt-20 bg-slate-50 border rounded-md shadow-lg flex justify-center items-center gap-2'>
              <span className='font-bold text-red-600'>No hay data disponible</span>
              <FontAwesomeIcon icon={faFileCircleXmark} className="text-red-500 text-xl" />
            </div>
          </div>
        )}

        <ModalGestionVisitas
          open={openModal}
          onClose={handleCloseModal}
          visitaEditar={visitaEditar}
          data={visitas}
        />

        <DeleteRegistros
          open={confirmOpen}
          onClose={() => !deleteLoading && setConfirmOpen(false)}
          onConfirm={confirmDelete}
          title="Eliminar Registro"
          message="¿Estás seguro de que deseas eliminar este registro? Esta acción no se puede deshacer."
          loading={deleteLoading}
        />

        <Snackbar
          open={snackbar.open}
          autoHideDuration={3000}
          onClose={handleCloseSnackbar}
          anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        >
          <Alert onClose={handleCloseSnackbar} severity={snackbar.severity} sx={{ width: '100%' }} className='bg-red-600'>
            {snackbar.message}
          </Alert>
        </Snackbar>
      </div>
    </ErrorBoundary>
  );
};

export default VisitasModule;