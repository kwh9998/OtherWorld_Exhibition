// Export-only cleanup for constant-material structural meshes. Positions, normals,
// indices, UV values and material assignments are copied byte-for-byte.
import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const plan=JSON.parse(await readFile(new URL('artifacts/review_export_plan.json',root),'utf8'));
const batch=plan.batches.find(b=>b.id===process.argv[2]);
const changes=[];
for(const asset of batch.assets){
  const path=new URL('public'+asset.url,root),bytes=await readFile(path);
  const jsonLength=bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,20+jsonLength));
  const binStart=20+jsonLength+8,oldBin=bytes.subarray(binStart);
  let removed=0;
  for(const mesh of doc.meshes){
    mesh.name=asset.source_mesh.split('.').at(-1);
    mesh.extras={sourceMesh:asset.source_mesh,sourceMaterialSlots:asset.slots};
    for(const primitive of mesh.primitives){
      if(primitive.attributes.TANGENT!==undefined){
        const a=doc.accessors[primitive.attributes.TANGENT],v=doc.bufferViews[a.bufferView];
        let invalid=false;
        for(let i=0;i<a.count;i++){
          const at=(v.byteOffset??0)+(a.byteOffset??0)+i*(v.byteStride??16);
          const length=Math.hypot(oldBin.readFloatLE(at),oldBin.readFloatLE(at+4),oldBin.readFloatLE(at+8));
          if(!Number.isFinite(length)||Math.abs(length-1)>.01){invalid=true;break;}
        }
        if(invalid){delete primitive.attributes.TANGENT;removed++;}
      }
      for(const [semantic,index] of Object.entries(primitive.attributes)) {
        if(!/^TEXCOORD_[1-9]$/.test(semantic))continue;
        const accessor=doc.accessors[index],view=doc.bufferViews[accessor.bufferView];
        if(accessor.componentType!==5126)continue;
        let invalid=0;
        for(let i=0;i<accessor.count;i++)for(let j=0;j<2;j++) {
          const value=oldBin.readFloatLE((view.byteOffset??0)+(accessor.byteOffset??0)+i*(view.byteStride??8)+j*4);
          if(!Number.isFinite(value))invalid++;
        }
        if(invalid){delete primitive.attributes[semantic];removed++;}
      }
    }
  }
  for(const node of doc.nodes??[])if(node.mesh!==undefined)node.name=asset.source_mesh.split('.').at(-1);
  const usedAccessors=new Set();
  for(const mesh of doc.meshes)for(const p of mesh.primitives){for(const i of Object.values(p.attributes))usedAccessors.add(i);if(p.indices!==undefined)usedAccessors.add(p.indices);}
  const accessorMap=new Map(),accessors=[];
  doc.accessors.forEach((a,i)=>{if(usedAccessors.has(i)){accessorMap.set(i,accessors.length);accessors.push(a);}});
  for(const mesh of doc.meshes)for(const p of mesh.primitives){for(const k in p.attributes)p.attributes[k]=accessorMap.get(p.attributes[k]);if(p.indices!==undefined)p.indices=accessorMap.get(p.indices);}
  const usedViews=new Set(accessors.map(a=>a.bufferView));
  const viewMap=new Map(),views=[],parts=[];let offset=0;
  doc.bufferViews.forEach((v,i)=>{if(usedViews.has(i)){
    if(offset%4){const pad=4-offset%4;parts.push(Buffer.alloc(pad));offset+=pad;}
    viewMap.set(i,views.length);views.push({...v,byteOffset:offset});
    parts.push(oldBin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength));offset+=v.byteLength;
  }});
  for(const a of accessors)a.bufferView=viewMap.get(a.bufferView);
  doc.accessors=accessors;doc.bufferViews=views;doc.buffers[0].byteLength=offset;
  let bin=Buffer.concat(parts);if(bin.length%4)bin=Buffer.concat([bin,Buffer.alloc(4-bin.length%4)]);
  let json=Buffer.from(JSON.stringify(doc));if(json.length%4)json=Buffer.concat([json,Buffer.alloc(4-json.length%4,0x20)]);
  const header=Buffer.alloc(20);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(20+json.length+8+bin.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);
  const binHeader=Buffer.alloc(8);binHeader.writeUInt32LE(bin.length);binHeader.writeUInt32LE(0x004e4942,4);
  const output=Buffer.concat([header,json,binHeader,bin]);await writeFile(path,output);
  changes.push({asset:asset.source_mesh,removedInvalidUnusedAttributeStreams:removed,originalBytes:bytes.length,finalBytes:output.length});
}
await writeFile(new URL(`artifacts/${batch.id}_preparation.json`,root),JSON.stringify(changes,null,2));
console.log('Prepared '+batch.id+' ('+changes.length+' files)');
