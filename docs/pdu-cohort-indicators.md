# Indicadores de cohorte disponibles para análisis PDU

El informe **Indicadores PDU de cohortes** usa solo información existente en MARSYS. Es descriptivo y no reemplaza las fórmulas ni metas que deba aprobar oficialmente la institución.

## Fuentes y criterios

- La cohorte se identifica con `Student.admission` (`YYYY10` para el primer período y `YYYY20` para el segundo) y la carrera registrada en el estudiante o en su versión curricular.
- Se excluyen del informe los estudiantes sin admisión válida o sin carrera identificable. El resultado muestra recuentos agregados, no datos personales.
- Una titulación se vincula a una persona mediante `TitulationProcess.studentId` y cuenta cuando su resultado es `GRADUATED`. Los registros antiguos sin vínculo con estudiante no se pueden asignar a una cohorte.
- Los períodos de matrícula se obtienen de `StudentEnrollment` y la fecha de inicio del semestre.

## Fórmulas

- **Estudiantes admitidos:** cantidad de estudiantes de la carrera y período de admisión.
- **Retención al año siguiente:** estudiantes de la cohorte con al menos una matrícula registrada durante el año calendario posterior, divididos por los estudiantes admitidos y multiplicados por 100. Si no hay matrículas de seguimiento para ese año en el conjunto disponible, el recuento y la tasa se presentan como no disponibles. La cobertura parcial de matrículas puede subestimar el resultado.
- **Titulación registrada:** estudiantes únicos de la cohorte con un proceso vinculado cuyo resultado sea `GRADUATED`, divididos por los estudiantes admitidos y multiplicados por 100. Un estudiante con procesos duplicados cuenta una vez.
- **Tiempo promedio hasta la titulación:** promedio de semestres académicos transcurridos entre el período de admisión y la fecha de defensa de las personas tituladas con fecha válida. El primer período comienza en el índice 0 y el segundo en el índice 1; la defensa se asigna al primer período si ocurre entre enero y junio, y al segundo si ocurre entre julio y diciembre. El resultado se expresa en años académicos, con precisión de medio año.
- **Titulación dentro de la duración curricular registrada:** usa como duración el mayor `CurriculumCourse.termNumber` de la versión curricular asignada al estudiante. Una defensa dentro de ese número de períodos cuenta como dentro de duración. El recuento y el porcentaje se calculan solo para titulados vinculados con fecha de defensa y una malla con semestres registrados; el denominador del porcentaje es ese grupo evaluable, no toda la cohorte.
- **Titulados sin fecha de defensa:** titulados vinculados a la cohorte cuyo proceso no tiene `defenseDate`. Se incluyen en la tasa de titulación, pero no en el promedio de tiempo.

## Ejemplo ilustrativo

Para una cohorte con 10 estudiantes admitidos, 7 con matrícula registrada durante el año siguiente y 3 titulados vinculados:

- Retención observada: `7 / 10 × 100 = 70 %`.
- Titulación registrada: `3 / 10 × 100 = 30 %`.
- Si los tres tiempos calculables fueran 3, 3,5 y 4 años académicos, el promedio sería `3,5 años`.

Estas cifras son un ejemplo de fórmula, no datos de MARSYS.

## Consulta y entrega preliminar

En **Reportes académicos → Indicadores PDU de cohortes**, el analista puede conservar las descargas CSV y Excel y preparar una versión imprimible del informe. La salida incluye las filas del filtro vigente, la fecha de generación, los criterios de cálculo y las limitaciones; desde el diálogo del navegador se puede guardar como PDF.

En **Gráficos e indicadores**, cada tarjeta permite descargar la gráfica como PNG de alta resolución (3×) o SVG vectorial. Estas gráficas describen los conjuntos académicos actualmente disponibles. No incluyen productividad de laboratorios porque MARSYS no cuenta con una estructura de datos de laboratorios para calcularla.

## Límites de interpretación

La duración curricular registrada es una aproximación basada en los períodos que aparecen en la malla disponible; no certifica que la malla esté completa ni sustituye la definición institucional de titulación oportuna. El informe no compara resultados con metas PDU aprobadas. Los datos sin vínculo, admisión, fecha de defensa o malla asignada quedan fuera del cálculo correspondiente y deben revisarse antes de usar el informe para decisiones institucionales.
