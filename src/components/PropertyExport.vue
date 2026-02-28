<script>
import axios from 'axios';

export default {
    data() {
        return {
            cachedCalibrations: []
        }
    },
    props: {
        ID: Number,
        properties: Array,
        urlPrefix: String
    },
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
            let referenceLink = this.urlPrefix + '/part/' + property.referenceID;
            let rowCells = `
                <tr>
                    <td>${property.measure.name}</td>
                    <td>${property.measure.value}</td>
                    <td>${property.measure.unit}</td>
                    <td><a href="${referenceLink}" target="_blank">${property.referenceID || ''}</a></td>
            `;
            if (property.calibrationID)
            {
                const calibration = await this.fetchCalibration(property.calibrationID);
                if (calibration)
                {
                    const partURLs = calibration.partIDs.map(
                        ID => `<a href="${this.urlPrefix}/part/${ID}" target="_blank">${ID}</a>`
                    ).join(', ');
                    const contextURLs = calibration.contextIDs.map(
                        ID => `<a href="${this.urlPrefix}/context/${ID}" target="_blank">${ID}</a>`
                    ).join(', ');
                    const experimentURLs = calibration.experimentIDs.map(
                        ID => `<a href="${this.urlPrefix}/experiment/${ID}" target="_blank">${ID}</a>`
                    ).join(', ');
                    rowCells += `
                        <td>${partURLs}</td>
                        <td>${contextURLs}</td>
                        <td>${experimentURLs}</td>
                    `;
                }
            }
            else
                rowCells += '<td></td><td></td><td></td>';
            for (let name of environmentNames)
            {
                let matchedQuantity = null;
                for (let quantity of property.environment)
                {
                    if (quantity.name == name)
                    {
                        matchedQuantity = quantity;
                        break;
                    }
                }
                if (matchedQuantity)
                    rowCells += '<td>' + matchedQuantity.value + ' ' + matchedQuantity.unit + '</td>';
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
                        <th class="table-header-environment">${name}</th>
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
            background-color: #F8F0F0;
            white-space: nowrap;
        }
        tr:nth-child(even) {
            background-color: #F9F9F9;
        }
        .table-header-calibration {
            background-color: #E8F0F8;
        }
        .table-header-environment {
            background-color: #F0F8F0;
        }
    </style>
</head>
<body>
    <h2>
        Exported Properties for 
        <a href="${this.urlPrefix}/part/${this.ID}" target="_blank">
            Part ${this.ID}
        </a>
    </h2>
    <table>
        <tbody>
            ${await this.createTable(this.properties)}
        </tbody>
    </table>
    <p><em>Exported on: ${new Date().toLocaleString()}</em></p>
</body>
</html>`;
            const blob = new Blob([htmlContent], { type: 'text/html' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'GPCS-Part-Property-' + this.ID + '.html';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }
    }
}
</script>

<template>
<a href="#" @click.prevent="exportHTML">
    {{ $t('export.Export as HTML') }}
</a>
</template>
