#!/usr/bin/env python3
"""Genera db/init/02_datos_prueba.sql a partir de la hoja Excel de datos.

Uso:  python3 tools/excel_a_sql.py datos/Base_de_Datos.xlsx db/init/02_datos_prueba.sql
Requiere: pip install openpyxl

La hoja contiene varios bloques, cada uno con una fila de título, una fila de
cabeceras y a continuación las filas de datos.
"""
import sys
import openpyxl

# título del bloque en el Excel -> (tabla, columnas)
BLOQUES = {
    "Usuarios": ("usuarios", ["correo", "nombre"]),
    "Tipos de Aula": ("tipos_aula", ["codigo", "descripcion"]),
    "Tipos de Incidencia": ("tipos_incidencia", ["codigo", "descripcion", "responsable"]),
    "Incidencia-Aula": ("incidencia_aula", ["tipo_incidencia", "tipo_aula"]),
    "Aulas": ("aulas", ["codigo", "descripcion", "tipo_aula", "responsable"]),
}
# orden de inserción (respeta las claves ajenas)
ORDEN = ["Usuarios", "Tipos de Aula", "Tipos de Incidencia", "Incidencia-Aula", "Aulas"]


def sql(valor):
    if valor is None or str(valor).strip() == "":
        return "NULL"
    return "'" + str(valor).strip().replace("\\", "\\\\").replace("'", "''") + "'"


def main(origen, destino):
    hoja = openpyxl.load_workbook(origen, data_only=True).worksheets[0]
    filas = [list(f) for f in hoja.iter_rows(values_only=True)]
    datos = {t: [] for t in BLOQUES}
    actual, saltar_cabecera = None, False
    for fila in filas:
        if not any(c is not None for c in fila):
            continue
        primera = str(fila[0]).strip() if fila[0] is not None else ""
        if primera in BLOQUES and all(c is None for c in fila[1:]):
            actual, saltar_cabecera = primera, True
            continue
        if actual is None:
            continue
        if saltar_cabecera:
            saltar_cabecera = False
            continue
        n = len(BLOQUES[actual][1])
        datos[actual].append((fila + [None] * n)[:n])

    out = [
        "-- Datos de prueba generados con tools/excel_a_sql.py a partir de datos/Base_de_Datos.xlsx",
        "SET NAMES utf8mb4;",
        "",
    ]
    for titulo in ORDEN:
        tabla, cols = BLOQUES[titulo]
        if not datos[titulo]:
            continue
        out.append(f"-- {titulo} ({len(datos[titulo])})")
        out.append(f"INSERT INTO {tabla} ({', '.join(cols)}) VALUES")
        out.append(",\n".join("  (" + ", ".join(sql(v) for v in f) + ")" for f in datos[titulo]) + ";")
        out.append("")
    with open(destino, "w", encoding="utf-8") as fh:
        fh.write("\n".join(out))
    print({BLOQUES[t][0]: len(datos[t]) for t in ORDEN})


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
