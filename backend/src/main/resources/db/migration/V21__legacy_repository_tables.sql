-- Previous deployments created these tables through Hibernate. Keep any existing rows.
CREATE TABLE IF NOT EXISTS eventos_comunicados (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    titulo VARCHAR(220) NOT NULL,
    slug VARCHAR(250) NOT NULL UNIQUE,
    categoria VARCHAR(30) NOT NULL,
    resumen VARCHAR(400) NOT NULL,
    contenido TEXT NOT NULL,
    imagen_url VARCHAR(350),
    fecha_evento DATE,
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    is_public BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mensajes_contacto (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre_completo VARCHAR(150) NOT NULL,
    correo_electronico VARCHAR(150) NOT NULL,
    telefono VARCHAR(15) NOT NULL,
    asunto VARCHAR(180) NOT NULL,
    mensaje TEXT NOT NULL,
    ip_address VARCHAR(45) NOT NULL,
    leido BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS leads_matricula (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    tipo_proceso VARCHAR(20) NOT NULL,
    apoderado_nombres VARCHAR(120) NOT NULL,
    apoderado_apellidos VARCHAR(120) NOT NULL,
    tipo_documento VARCHAR(10) NOT NULL,
    numero_documento VARCHAR(15) NOT NULL,
    telefono_contacto VARCHAR(15) NOT NULL,
    correo_electronico VARCHAR(150) NOT NULL,
    alumno_nombres VARCHAR(120) NOT NULL,
    alumno_apellidos VARCHAR(120) NOT NULL,
    nivel_academico VARCHAR(20) NOT NULL,
    grado_ingreso VARCHAR(50) NOT NULL,
    colegio_procedencia VARCHAR(180),
    comentarios TEXT,
    canal_contacto_preferido VARCHAR(20) NOT NULL,
    acepta_terminos BOOLEAN NOT NULL,
    acepta_politica_datos BOOLEAN NOT NULL,
    consent_timestamp DATETIME(6) NOT NULL,
    ip_address VARCHAR(45) NOT NULL,
    user_agent VARCHAR(255),
    estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    created_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS libro_reclamaciones (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    codigo_reclamacion VARCHAR(30) NOT NULL UNIQUE,
    anio INT NOT NULL,
    correlativo INT NOT NULL,
    reclamante_tipo_doc VARCHAR(10) NOT NULL,
    reclamante_numero_doc VARCHAR(15) NOT NULL,
    reclamante_nombres VARCHAR(120) NOT NULL,
    reclamante_apellidos VARCHAR(120) NOT NULL,
    reclamante_domicilio VARCHAR(250) NOT NULL,
    reclamante_telefono VARCHAR(15) NOT NULL,
    reclamante_correo VARCHAR(150) NOT NULL,
    es_menor_edad BOOLEAN NOT NULL DEFAULT FALSE,
    nombre_alumno_afectado VARCHAR(180),
    tipo_bien_servicio VARCHAR(20) NOT NULL,
    monto_reclamado DECIMAL(10,2),
    descripcion_bien_servicio VARCHAR(300) NOT NULL,
    tipo_accion VARCHAR(15) NOT NULL,
    detalle_reclamacion TEXT NOT NULL,
    pedido_consumidor TEXT NOT NULL,
    fecha_registro DATETIME(6) NOT NULL,
    fecha_limite_respuesta DATE NOT NULL,
    estado_respuesta VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    ip_address VARCHAR(45) NOT NULL,
    INDEX idx_libro_reclamaciones_numero (anio, correlativo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inscripciones_vacaciones (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    apoderado_nombres VARCHAR(120) NOT NULL,
    apoderado_apellidos VARCHAR(120) NOT NULL,
    numero_documento VARCHAR(15) NOT NULL,
    telefono_contacto VARCHAR(15) NOT NULL,
    correo_electronico VARCHAR(150) NOT NULL,
    alumno_nombres VARCHAR(120) NOT NULL,
    alumno_edad INT NOT NULL,
    taller_seleccionado VARCHAR(80) NOT NULL,
    turno_preferido VARCHAR(20) NOT NULL,
    acepta_terminos BOOLEAN NOT NULL,
    acepta_politica_datos BOOLEAN NOT NULL,
    consent_timestamp DATETIME(6) NOT NULL,
    ip_address VARCHAR(45) NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'REGISTRADO',
    created_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
