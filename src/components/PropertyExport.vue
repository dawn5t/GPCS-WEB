<script>
import axios from 'axios';
import { escapeHtml, propertyLink, samePropertySelection } from '@/utils/propertyExportHtml.js';

export default {
    data() {
        return {
            cachedCalibrations: [],
            exportGeneration: 0,
        }
    },
    props: {
        ID: Number,
        properties: Array,
        label: String,
        urlPrefix: String
    },
    watch: {
        ID() { this.exportGeneration += 1; },
        properties(next, previous) {
            if (!samePropertySelection(next, previous)) this.exportGeneration += 1;
        },
    },
    beforeUnmount() { this.exportGeneration += 1; },
    methods: {
        async fetchCalibration(ID) {
            for (const calibration of this.cachedCalibrations)
            {
                if (calibration.ID == ID)
                    return calibration;
            }
            let calibration = null;
            try {
                const response = await axios.get('/api/calibration/detail/' + ID);
                calibration = response.data;
                this.cachedCalibrations.push(calibration);
            } catch (error) {
                console.error('Error fetching calibration:', error);
            }
            return calibration;
        },
        async createRow(property, environmentNames) {
            let rowCells = `
                <tr>
                    <td>${escapeHtml(property.measure.name)}</td>
                    <td>${escapeHtml(property.measure.value)}</td>
                    <td>${escapeHtml(property.measure.unit)}</td>
                    <td>${propertyLink(this.urlPrefix, 'part', property.referenceID)}</td>
                    <td>${propertyLink(this.urlPrefix, 'method', property.methodID)}</td>
                    <td>${escapeHtml(property.provenance == null ? '' : typeof property.provenance === 'object' ? JSON.stringify(property.provenance) : property.provenance)}</td>
            `;
            if (property.calibrationID)
            {
                const calibration = await this.fetchCalibration(property.calibrationID);
                if (calibration)
                {
                    const partURLs = (calibration.partIDs || []).map(
                        ID => propertyLink(this.urlPrefix, 'part', ID)
                    ).join(', ');
                    const contextURLs = (calibration.contextIDs || []).map(
                        ID => propertyLink(this.urlPrefix, 'context', ID)
                    ).join(', ');
                    const experimentURLs = (calibration.experimentIDs || []).map(
                        ID => propertyLink(this.urlPrefix, 'experiment', ID)
                    ).join(', ');
                    rowCells += `
                        <td>${partURLs}</td>
                        <td>${contextURLs}</td>
                        <td>${experimentURLs}</td>
                    `;
                } else rowCells += `<td colspan="3">Calibration ${escapeHtml(property.calibrationID)} (details unavailable)</td>`;
            }
            else
                rowCells += '<td></td><td></td><td></td>';
            for (let name of environmentNames)
            {
                let matchedQuantity = null;
                for (let quantity of (property.environment || []))
                {
                    if (quantity.name == name)
                    {
                        matchedQuantity = quantity;
                        break;
                    }
                }
                if (matchedQuantity)
                    rowCells += '<td>' + escapeHtml(matchedQuantity.value) + ' ' + escapeHtml(matchedQuantity.unit) + '</td>';
                else
                    rowCells += '<td></td>';
            }
            rowCells += '</tr>';
            return rowCells;
        },
        async createTable(properties) {
            let uniqueEnvironmentNames = new Set();
            for (let property of properties)
            {
                if (property.environment)
                {
                    for (let quantity of property.environment)
                        uniqueEnvironmentNames.add(quantity.name);
                }
            }
            let environmentNames = Array.from(uniqueEnvironmentNames).sort();
            
            const header = `
                <tr>
                    <th rowspan="2">Quantity</th>
                    <th rowspan="2">Value</th>
                    <th rowspan="2">Unit</th>
                    <th rowspan="2">Reference Part</th>
                    <th rowspan="2">Method</th>
                    <th rowspan="2">Source</th>
                    <th class="table-header-calibration" colspan="3">
                        Calibration
                    </th>
                    <th class="table-header-environment" colspan="${environmentNames.length}">
                        Environment
                    </th>
                </tr>
                <tr>
                    <th class="table-header-calibration">Parts</th>
                    <th class="table-header-calibration">Contexts</th>
                    <th class="table-header-calibration">Experiments</th>
                    ${environmentNames.map(name => `
                        <th class="table-header-environment">${escapeHtml(name)}</th>
                    `).join('')}
                </tr>
            `;
            let body = '';
            for (const property of properties)
            {
                let row = await this.createRow(property, environmentNames);
                body += row;
            }
            
            return header + body;
        },
        async exportHTML() {
            if (!this.properties || this.properties.length == 0) {
                return;
            }
            const generation = ++this.exportGeneration;
            const partID = this.ID;
            const properties = this.properties.slice();
        
            let htmlContent = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>GPCS - Exported Properties</title>
    <style>
        table {
            border-collapse: collapse;
            margin: 20px 0;
            text-align: center;
            width: 100%;
        }
        th, td {
            border: 1px solid #D0D0D0;
            padding: 8px;
        }
        th {
            background-color: #F3F4F5;
            white-space: nowrap;
        }
        tr:nth-child(even) {
            background-color: #F9F9F9;
        }
        .table-header-calibration {
            background-color: #F3F4F5;
        }
        .table-header-environment {
            background-color: #F3F4F5;
        }
    </style>
</head>
<body>
    <h2>
        Exported Properties for 
        <a href="${escapeHtml(this.urlPrefix)}/part/${encodeURIComponent(String(partID))}" target="_blank">
            Part ${escapeHtml(partID)}
        </a>
    </h2>
    <table>
        <tbody>
            ${await this.createTable(properties)}
        </tbody>
    </table>
    <p><em>Exported on: ${new Date().toLocaleString()}</em></p>
</body>
</html>`;
            if (generation !== this.exportGeneration) return;
            const blob = new Blob([htmlContent], { type: 'text/html' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'GPCS-Part-Property-' + partID + '.html';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }
    }
}
</script>

<template>
<button type="button" class="gpcs-button" :disabled="!properties?.length" @click="exportHTML">
    {{ label || $t('export.Export as HTML') }}
</button>
</template>
