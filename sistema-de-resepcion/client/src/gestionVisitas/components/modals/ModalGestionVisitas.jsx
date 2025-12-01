import { useState, useEffect } from 'react';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import axios from 'axios';
import moment from 'moment';
import {
  TextField, Button, Alert,
  FormControl, InputLabel, Select, MenuItem, Modal
} from '@mui/material';
import { DatePicker, LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';

const api = axios.create({
  baseURL: 'http://localhost:5000'
});

const validationSchema = Yup.object().shape({
  cedula: Yup.string()
    .required('La cédula es un campo obligatorio')
    .test(
      'es-numero',
      'La cédula solo puede contener números',
      (value) => /^\d+$/.test(value)
    )
    .min(6, 'La cédula debe tener mínimo 6 caracteres')
    .max(10, 'La cédula debe tener máximo 10 caracteres')
    .test(
      'longitud-valida',
      'La cédula debe tener entre 6 y 10 dígitos',
      (value) => value.length >= 6 && value.length <= 10
    ),
  nombre: Yup.string().required('Nombre es obligatorio'),
  apellido: Yup.string().required('Apellido es obligatorio'),
  empresa: Yup.string().required('Empresa es obligatoria'),
  area: Yup.string().required('Área es obligatoria'),
  elementos_ingresa: Yup.string().required('Elementos ingresados requeridos'),
  autoriza_ingreso: Yup.string().required('Autorizador requerido'),
  placa: Yup.string().max(6, 'Máximo 6 caracteres para placa'),
});

const initialFormValues = {
  id: '',
  cedula: '',
  nombre: '',
  apellido: '',
  empresa: '',
  area: '',
  elementos_ingresa: '',
  autoriza_ingreso: '',
  placa: '',
  carnet: '',
  arl_entidad: '',
  arl_mes_vigencia: moment().format('YYYY-MM'),
  eps_entidad: '',
  eps_mes_vigencia: moment().format('YYYY-MM'),
  hora_ingreso: moment().format('YYYY-MM-DDTHH:mm'),
  hora_salida: ''
};

const ModalGestionVisitas = ({ open, onClose, visitaEditar, data }) => {
  const [showARLForm, setShowARLForm] = useState(false);
  const [showEPSForm, setShowEPSForm] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [personaEncontrada, setPersonaEncontrada] = useState(null);
  const [tieneARLVigente, setTieneARLVigente] = useState(false);
  const [tieneEPSVigente, setTieneEPSVigente] = useState(false);

  const datosVisitas = Array.isArray(data) ? data : (data?.data ? data.data : []);

  const getMonthFromISO = (isoString) => {
    if (!isoString) return '';
    if (/^\d{4}-\d{2}$/.test(isoString)) return isoString;
    return isoString.substring(0, 7);
  };

  // Función para encontrar el registro más reciente de una persona
  const encontrarRegistroMasReciente = (cedula) => {
    if (!cedula || datosVisitas.length === 0) return null;

    // Filtrar todos los registros de esta cédula
    const registrosPersona = datosVisitas.filter(item =>
      item.cedula && item.cedula.toString() === cedula.toString()
    );

    if (registrosPersona.length === 0) return null;

    // Encontrar el registro más reciente (con ID más alto)
    return registrosPersona.reduce((masReciente, actual) => {
      return (actual.id > masReciente.id) ? actual : masReciente;
    });
  };

  const verificarVigencias = (registro) => {
    if (!registro) return;

    const mesActualUTC = moment.utc();
    const inicioMesActualUTC = mesActualUTC.clone().startOf('month');

    const arlVigente = registro.arl_mes_vigencia &&
      moment.utc(registro.arl_mes_vigencia).isSameOrAfter(inicioMesActualUTC, 'month');

    const epsVigente = registro.eps_mes_vigencia &&
      moment.utc(registro.eps_mes_vigencia).isSameOrAfter(inicioMesActualUTC, 'month');

    setTieneARLVigente(arlVigente);
    setTieneEPSVigente(epsVigente);
    setShowARLForm(!arlVigente);
    setShowEPSForm(!epsVigente);
  };

  const autocompletarDesdeData = (cedula) => {
    if (!cedula || datosVisitas.length === 0) return;

    // Buscar el registro MÁS RECIENTE de esta persona
    const registroMasReciente = encontrarRegistroMasReciente(cedula);

    if (registroMasReciente) {
      setPersonaEncontrada(registroMasReciente);
      verificarVigencias(registroMasReciente);

      formik.setValues({
        ...formik.values,
        nombre: registroMasReciente.nombre || '',
        apellido: registroMasReciente.apellido || '',
        empresa: registroMasReciente.empresa || '',
        area: registroMasReciente.area || formik.values.area,
        elementos_ingresa: registroMasReciente.elementos_ingresa || formik.values.elementos_ingresa,
        autoriza_ingreso: registroMasReciente.autoriza_ingreso || formik.values.autoriza_ingreso,
        placa: registroMasReciente.placa || formik.values.placa,
        carnet: registroMasReciente.visita_carnet || registroMasReciente.persona_carnet || '',
        arl_entidad: registroMasReciente.arl_entidad || '',
        arl_mes_vigencia: getMonthFromISO(registroMasReciente.arl_mes_vigencia),
        eps_mes_vigencia: getMonthFromISO(registroMasReciente.eps_mes_vigencia),
        eps_entidad: registroMasReciente.eps_entidad || '',
        hora_salida: null
      });
    } else {
      setPersonaEncontrada(null);
      setTieneARLVigente(false);
      setTieneEPSVigente(false);
      setShowARLForm(true);
      setShowEPSForm(true);

      formik.setValues({
        ...formik.values,
        nombre: '',
        apellido: '',
        empresa: '',
        carnet: '',
        arl_entidad: '',
        arl_mes_vigencia: moment().format('YYYY-MM'),
        eps_entidad: '',
        eps_mes_vigencia: moment().format('YYYY-MM')
      });
    }
  };
  const formik = useFormik({
    initialValues: initialFormValues,
    validationSchema,
    enableReinitialize: true,
    onSubmit: async (values) => {
      try {
        setCargando(true);
        setError('');

        // Validación más robusta para el ID
        const isEditMode = values.id && values.id !== '' && values.id !== 'undefined' && values.id !== null;

        // Determinar valores de ARL y EPS (solo para creación)
        const arlData = !isEditMode ? {
          arl_entidad: showARLForm
            ? values.arl_entidad
            : personaEncontrada?.arl_entidad || '',
          arl_mes_vigencia: showARLForm
            ? getMonthFromISO(values.arl_mes_vigencia)
            : personaEncontrada?.arl_mes_vigencia
              ? getMonthFromISO(personaEncontrada.arl_mes_vigencia)
              : ''
        } : {};

        const epsData = !isEditMode ? {
          eps_entidad: showEPSForm
            ? values.eps_entidad
            : personaEncontrada?.eps_entidad || '',
          eps_mes_vigencia: showEPSForm
            ? getMonthFromISO(values.eps_mes_vigencia)
            : personaEncontrada?.eps_mes_vigencia
              ? getMonthFromISO(personaEncontrada.eps_mes_vigencia)
              : ''
        } : {};

        // Payload base común
        const payload = {
          ...(isEditMode && { id: values.id }),
          cedula: values.cedula,
          nombre: values.nombre,
          apellido: values.apellido,
          empresa: values.empresa,
          area: values.area,
          elementos_ingresa: values.elementos_ingresa,
          autoriza_ingreso: values.autoriza_ingreso,
          placa: values.placa || null,
          visita_carnet: values.carnet || null,
          hora_ingreso: values.hora_ingreso
            ? moment(values.hora_ingreso).format('YYYY-MM-DDTHH:mm:00')
            : moment().format('YYYY-MM-DDTHH:mm:00'),
          hora_salida: values.hora_salida
            ? moment(values.hora_salida).format('YYYY-MM-DDTHH:mm:00')
            : null,
          // Solo incluir ARL y EPS en modo creación
          ...(!isEditMode && arlData),
          ...(!isEditMode && epsData)
        };

        if (isEditMode) {
          await api.patch(`/visitas/${values.id}`, payload);
        } else {
          await api.post('/visitas', payload);
        }

        onClose();
      } catch (err) {
        setError(err.response?.data?.error || 'Error al guardar la visita');
      } finally {
        setCargando(false);
      }
    }
  });

  useEffect(() => {
    if (open && !visitaEditar && formik.values.cedula && formik.values.cedula.length >= 6) {
      autocompletarDesdeData(formik.values.cedula);
    }
  }, [formik.values.cedula, open]);

  useEffect(() => {
    if (open) {
      if (visitaEditar) {
        // Para edición, primero busca el registro específico a editar
        const visitaData = datosVisitas.find(v => v.id === visitaEditar.id) || visitaEditar;

        // Luego busca el registro más reciente de esta persona para verificar vigencias
        const registroMasReciente = encontrarRegistroMasReciente(visitaData.cedula);

        // Si hay un registro más reciente, usar esos datos para verificar vigencias
        const registroParaVerificar = registroMasReciente && registroMasReciente.id !== visitaData.id
          ? registroMasReciente
          : visitaData;

        formik.setValues({
          id: visitaData.visita_id || visitaData.id || '',
          cedula: visitaData.cedula || '',
          nombre: visitaData.nombre || '',
          apellido: visitaData.apellido || '',
          empresa: visitaData.empresa || '',
          area: visitaData.area || '',
          elementos_ingresa: visitaData.elementos_ingresa || '',
          autoriza_ingreso: visitaData.autoriza_ingreso || '',
          placa: visitaData.placa || '',
          carnet: visitaData.visita_carnet || visitaData.persona_carnet || '',
          arl_entidad: visitaData.arl_entidad || '',
          arl_mes_vigencia: getMonthFromISO(visitaData.arl_mes_vigencia) || moment().format('YYYY-MM'),
          eps_entidad: visitaData.eps_entidad || '',
          eps_mes_vigencia: getMonthFromISO(visitaData.eps_mes_vigencia) || moment().format('YYYY-MM'),
          hora_ingreso: visitaData.hora_ingreso
            ? moment(visitaData.hora_ingreso).format('YYYY-MM-DDTHH:mm')
            : moment().format('YYYY-MM-DDTHH:mm'),
          hora_salida: visitaData.hora_salida
            ? moment(visitaData.hora_salida).format('YYYY-MM-DDTHH:mm')
            : null
        });

        verificarVigencias(registroParaVerificar);
      } else {
        formik.resetForm({
          values: {
            ...initialFormValues,
            hora_ingreso: moment().format('YYYY-MM-DDTHH:mm'),
            arl_mes_vigencia: moment().format('YYYY-MM'),
            eps_mes_vigencia: moment().format('YYYY-MM')
          }
        });
        setShowARLForm(true);
        setShowEPSForm(true);
        setPersonaEncontrada(null);
        setTieneARLVigente(false);
        setTieneEPSVigente(false);
      }
    }
  }, [visitaEditar, open]);

  return (
    <Modal open={open} onClose={onClose}>
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90%] max-w-[800px] bg-white shadow-2xl p-2 max-h-[90vh] overflow-y-auto rounded-lg">
        <span className='text-3xl font-bold bg-gradient-to-r from-[#b30059] to-[#ff99cc] bg-clip-text text-transparent flex justify-center mb-2'>
          {visitaEditar ? 'Editar Visita' : 'Registrar Visita'}
        </span>

        {personaEncontrada && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Se encontró un registro con esta cédula. Los datos se han autocompletado.
            {(tieneARLVigente || tieneEPSVigente) && (
              <div>
                {tieneARLVigente && <div>ARL vigente encontrada</div>}
                {tieneEPSVigente && <div>EPS vigente encontrada</div>}
              </div>
            )}
          </Alert>
        )}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <form onSubmit={formik.handleSubmit}>
          <div className='grid grid-cols-3 gap-2 border rounded-md shadow-lg p-2'>
            <TextField
              label="Cédula"
              name="cedula"
              value={formik.values.cedula}
              onChange={(e) => {
                formik.handleChange(e);
                if (personaEncontrada && e.target.value !== personaEncontrada.cedula) {
                  setPersonaEncontrada(null);
                }
              }}
              onBlur={formik.handleBlur}
              error={formik.touched.cedula && Boolean(formik.errors.cedula)}
              helperText={formik.touched.cedula && formik.errors.cedula}
              size="small"
              fullWidth
            />

            <TextField
              label="Nombre"
              name="nombre"
              value={formik.values.nombre}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              error={formik.touched.nombre && Boolean(formik.errors.nombre)}
              helperText={formik.touched.nombre && formik.errors.nombre}
              size="small"
              fullWidth
              disabled={!!personaEncontrada}
            />

            <TextField
              label="Apellido"
              name="apellido"
              value={formik.values.apellido}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              error={formik.touched.apellido && Boolean(formik.errors.apellido)}
              helperText={formik.touched.apellido && formik.errors.apellido}
              size="small"
              fullWidth
              disabled={!!personaEncontrada}
            />

            <TextField
              label="Empresa"
              name="empresa"
              value={formik.values.empresa}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              error={formik.touched.empresa && Boolean(formik.errors.empresa)}
              helperText={formik.touched.empresa && formik.errors.empresa}
              size="small"
              fullWidth
              disabled={!!personaEncontrada}
            />

            <TextField
              label="Área"
              name="area"
              value={formik.values.area}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              error={formik.touched.area && Boolean(formik.errors.area)}
              helperText={formik.touched.area && formik.errors.area}
              size="small"
              fullWidth
            />

            <TextField
              label="Elementos Ingresa"
              name="elementos_ingresa"
              value={formik.values.elementos_ingresa}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              error={formik.touched.elementos_ingresa && Boolean(formik.errors.elementos_ingresa)}
              helperText={formik.touched.elementos_ingresa && formik.errors.elementos_ingresa}
              size="small"
              fullWidth
            />

            <TextField
              label="Autoriza Ingreso"
              name="autoriza_ingreso"
              value={formik.values.autoriza_ingreso}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              error={formik.touched.autoriza_ingreso && Boolean(formik.errors.autoriza_ingreso)}
              helperText={formik.touched.autoriza_ingreso && formik.errors.autoriza_ingreso}
              size="small"
              fullWidth
            />

            <TextField
              label="Carnet"
              name="carnet"
              value={formik.values.carnet}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              size="small"
              fullWidth
              disabled={!!personaEncontrada}
            />

            <TextField
              label="Placa"
              name="placa"
              value={formik.values.placa}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              error={formik.touched.placa && Boolean(formik.errors.placa)}
              helperText={formik.touched.placa && formik.errors.placa}
              size="small"
              fullWidth
            />
          { !visitaEditar &&(
            <>
            <TextField
              label="Hora de Ingreso"
              name="hora_ingreso"
              type="datetime-local"
              value={formik.values.hora_ingreso}
              onChange={formik.handleChange}
              InputLabelProps={{ shrink: true }}
              size="small"
              fullWidth
            />
              <TextField
                label="Hora de Salida"
                name="hora_salida"
                type="datetime-local"
                value={formik.values.hora_salida || ''}
                onChange={formik.handleChange}
                InputLabelProps={{ shrink: true }}
                size="small"
                fullWidth
              />
            </>
            )}
          </div>

          {(showARLForm || showEPSForm) && !visitaEditar && (
            <div className="flex flex-wrap justify-between gap-1 mb-6">
              {showARLForm && (
                <div className="p-4 flex-1 min-w-[300px] bg-white rounded-lg shadow">
                  <h3 className="text-center mb-4 text-lg font-medium bg-gradient-to-r from-[#b30059] to-[#ff99cc] bg-clip-text text-transparent">
                    Datos ARL
                  </h3>
                  <div className="flex flex-col gap-4">
                    <FormControl fullWidth size="small">
                      <InputLabel>Entidad ARL</InputLabel>
                      <Select
                        name="arl_entidad"
                        value={formik.values.arl_entidad}
                        onChange={formik.handleChange}
                        label="Entidad ARL"
                      >
                        <MenuItem value="Positiva">Positiva</MenuItem>
                        <MenuItem value="Colmena">Colmena</MenuItem>
                        <MenuItem value="Sura">Sura</MenuItem>
                        <MenuItem value="Otro">Otro</MenuItem>
                      </Select>
                    </FormControl>

                    <LocalizationProvider dateAdapter={AdapterDateFns}>
                      <DatePicker
                        label="Mes Vigencia ARL"
                        views={['year', 'month']}
                        value={formik.values.arl_mes_vigencia ? moment(formik.values.arl_mes_vigencia, "YYYY-MM").toDate() : new Date()}
                        onChange={(date) => {
                          if (date) {
                            formik.setFieldValue('arl_mes_vigencia', moment(date).format("YYYY-MM"));
                          }
                        }}
                        renderInput={(params) => (
                          <TextField {...params} fullWidth size="small" className="w-full" />
                        )}
                      />
                    </LocalizationProvider>
                  </div>
                </div>
              )}

              {showEPSForm && (
                <div className="p-4 flex-1 min-w-[300px] bg-white rounded-lg shadow">
                  <h3 className="text-center mb-4 text-lg font-medium bg-gradient-to-r from-[#b30059] to-[#ff99cc] bg-clip-text text-transparent">
                    Datos EPS
                  </h3>
                  <div className="flex flex-col gap-4">
                    <FormControl fullWidth size="small">
                      <InputLabel>Entidad EPS</InputLabel>
                      <Select
                        name="eps_entidad"
                        value={formik.values.eps_entidad}
                        onChange={formik.handleChange}
                        label="Entidad EPS"
                      >
                        <MenuItem value="Sanitas">Sanitas</MenuItem>
                        <MenuItem value="Sura">Sura</MenuItem>
                        <MenuItem value="Nueva EPS">Nueva EPS</MenuItem>
                        <MenuItem value="Otro">Otro</MenuItem>
                      </Select>
                    </FormControl>

                    <LocalizationProvider dateAdapter={AdapterDateFns}>
                      <DatePicker
                        label="Mes Vigencia EPS"
                        views={['year', 'month']}
                        value={formik.values.eps_mes_vigencia ? moment(formik.values.eps_mes_vigencia, "YYYY-MM").toDate() : new Date()}
                        onChange={(date) => {
                          if (date) {
                            formik.setFieldValue('eps_mes_vigencia', moment(date).format("YYYY-MM"));
                          }
                        }}
                        renderInput={(params) => (
                          <TextField {...params} fullWidth size="small" className="w-full" />
                        )}
                      />
                    </LocalizationProvider>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className='flex justify-center items-center'>
            <div className='flex justify-between gap-4 mt-2 w-[60%]'>
              <Button
                type="submit"
                variant="contained"
                fullWidth
                disabled={cargando}
              >
                {cargando ? 'Procesando...' : visitaEditar ? 'Actualizar' : 'Registrar'}
              </Button>
              <Button
                onClick={onClose}
                variant="outlined"
                fullWidth
                disabled={cargando}
              >
                Cancelar
              </Button>
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
};

export default ModalGestionVisitas;