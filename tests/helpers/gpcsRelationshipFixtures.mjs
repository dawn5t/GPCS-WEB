export function createRelationshipSnapshot() {
  return {
    source: 'http://example.test',
    startedAt: '2026-07-16T02:00:00.000Z',
    finishedAt: '2026-07-16T02:00:01.000Z',
    settings: {
      pageSize: 100,
      concurrency: 4,
      retries: 3,
      requestTimeoutMs: 30000,
    },
    pagination: {
      experimentPagesFetched: 1,
      contextPagesFetched: 1,
    },
    expected: {
      experiments: 2,
      contexts: 1,
    },
    listed: {
      experiments: 2,
      contexts: 1,
    },
    requested: {
      experiments: 2,
      contexts: 1,
      methods: 2,
      parts: 3,
    },
    experiments: [
      {
        ID: 1,
        name: 'Direct experiment',
        methodID: 7,
        records: [
          {
            ID: 10,
            sampleID: 100,
            name: 'OD600',
            value: 0.3,
            unit: '',
            contextID: 2,
            partIDs: [3, '3'],
            environment: [],
          },
        ],
      },
      {
        ID: 2,
        name: 'Context experiment',
        methodID: 8,
        records: [
          {
            ID: 11,
            sampleID: 101,
            name: 'Fluorescence',
            value: 20,
            unit: 'a.u.',
            contextID: 2,
            partIDs: [4],
            environment: [],
          },
        ],
      },
    ],
    records: [
      {
        experimentID: 1,
        experimentName: 'Direct experiment',
        recordID: 10,
        recordIndex: 1,
        sampleID: 100,
        name: 'OD600',
        value: 0.3,
        unit: '',
        contextID: 2,
        contextName: 'Context 2',
        contextType: 'replication',
        contextHost: 'E. coli',
        partIDs: [3, '3'],
        environment: [],
      },
      {
        experimentID: 2,
        experimentName: 'Context experiment',
        recordID: 11,
        recordIndex: 1,
        sampleID: 101,
        name: 'Fluorescence',
        value: 20,
        unit: 'a.u.',
        contextID: 2,
        contextName: 'Context 2',
        contextType: 'replication',
        contextHost: 'E. coli',
        partIDs: [4],
        environment: [],
      },
    ],
    contexts: [
      {
        ID: 2,
        name: 'Context 2',
        type: 'replication',
        host: 'E. coli',
        unit: {
          name: 'root',
          references: [
            { type: 'internal', namespace: 'part', ID: 3 },
            { type: 'internal', namespace: 'part', ID: '3' },
          ],
          subunits: [
            {
              name: 'nested',
              subunits: [],
              references: [
                { type: 'internal', namespace: 'part', ID: 5 },
              ],
            },
          ],
        },
        references: [
          {
            type: 'database',
            namespace: 'plasmid',
            database: 'LabDatabase',
            ID: 8039,
            link: 'http://10.30.76.2:8080/LabDatabase/plasmid/8039',
          },
        ],
      },
    ],
    methods: [
      {
        ID: 7,
        name: 'Method 7',
        operations: [],
        references: [],
      },
      {
        ID: 8,
        name: 'Method 8',
        operations: [],
        references: [],
      },
    ],
    parts: [
      {
        ID: 3,
        name: 'Part 3',
        functionality: 'CDS',
        sequence: 'ATGC',
      },
      {
        ID: 4,
        name: 'Part 4',
        functionality: 'CDS',
        sequence: 'ATGC',
      },
      {
        ID: 5,
        name: 'Part 5',
        functionality: 'CDS',
        sequence: 'ATGC',
      },
    ],
    referenced: {
      contextIDs: ['2'],
      methodIDs: ['7', '8'],
      partIDs: ['3', '4', '5'],
      externalReferences: [
        {
          contextID: 2,
          type: 'database',
          namespace: 'plasmid',
          database: 'LabDatabase',
          ID: 8039,
          link: 'http://10.30.76.2:8080/LabDatabase/plasmid/8039',
        },
      ],
    },
    failures: {
      experimentList: [],
      experiments: [],
      contextList: [],
      contexts: [],
      recordContexts: [],
      methods: [],
      parts: [],
      sequences: [],
    },
    logs: [],
  };
}

export function createPhase2CRelationshipSnapshot() {
  const snapshot = createRelationshipSnapshot();
  const secondContextRecord = {
    ID: 12,
    sampleID: 102,
    name: 'Growth rate',
    value: 0.5,
    unit: '1/h',
    contextID: 6,
    partIDs: [6],
    environment: [],
  };

  snapshot.experiments[0].records.push(secondContextRecord);
  snapshot.records.push({
    experimentID: 1,
    experimentName: 'Direct experiment',
    recordID: 12,
    recordIndex: 2,
    sampleID: 102,
    name: 'Growth rate',
    value: 0.5,
    unit: '1/h',
    contextID: 6,
    contextName: 'Context 6',
    contextType: 'expression',
    contextHost: 'S. cerevisiae',
    partIDs: [6],
    environment: [],
  });
  snapshot.contexts.push({
    ID: 6,
    name: 'Context 6',
    type: 'expression',
    host: 'S. cerevisiae',
    unit: {
      name: 'root',
      references: [
        { type: 'internal', namespace: 'part', ID: 9 },
      ],
      subunits: [],
    },
    references: [],
  });
  snapshot.parts.push(
    {
      ID: 6,
      name: 'Part 6',
      functionality: 'promoter',
      sequence: 'ATGC',
    },
    {
      ID: 9,
      name: 'Part 9',
      functionality: 'CDS',
      sequence: 'ATGC',
    },
  );
  snapshot.expected.contexts = 2;
  snapshot.listed.contexts = 2;
  snapshot.requested.contexts = 2;
  snapshot.requested.parts = 5;
  snapshot.referenced.contextIDs = ['2', '6'];
  snapshot.referenced.partIDs = ['3', '4', '5', '6', '9'];

  return snapshot;
}
