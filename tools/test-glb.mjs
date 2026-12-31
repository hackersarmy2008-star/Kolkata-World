import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';

await MeshoptEncoder.ready;

const doc = new Document();
const buffer = doc.createBuffer();

const positions = doc.createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array([
        0, 0, 0,
        10, 0, 0,
        0, 0, 10
    ]))
    .setBuffer(buffer);

const primitive = doc.createPrimitive()
    .setAttribute('POSITION', positions);

const mesh = doc.createMesh('Test Mesh')
    .addPrimitive(primitive);

const node = doc.createNode('Test Node')
    .setMesh(mesh);

doc.createScene('Test Scene').addChild(node);

doc.createExtension(EXTMeshoptCompression)
    .setRequired(true);

const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression])
    .registerDependencies({
        'meshopt.encoder': MeshoptEncoder
    });

await io.write('public/optimized/test.glb', doc);

console.log('SUCCESS: Compressed GLB created');
