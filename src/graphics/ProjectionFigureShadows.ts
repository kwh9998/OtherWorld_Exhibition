import { Box3, BufferAttribute, Color, DoubleSide, LinearFilter, Mesh, MeshBasicMaterial, Object3D, OrthographicCamera, Scene, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget } from 'three';

/** Cached, geometry-derived floor silhouettes for the two static gallery figures. */
export class ProjectionFigureShadows {
  readonly target=new WebGLRenderTarget(768,768,{minFilter:LinearFilter,magFilter:LinearFilter,depthBuffer:false});
  readonly bounds=new Vector4();
  readonly floorY:number;
  constructor(renderer:WebGLRenderer,scene:Scene,source:Vector3){
    const figures:Object3D[]=[];
    scene.traverse(o=>{if(/:PersistentLevel\.StaticMeshActor_18[01]$/.test(o.userData.sourceActor??'')&&o.userData.sourceMesh==='/Game/Fab/model.model')figures.push(o);});
    if(figures.length!==2)throw new Error('Expected the two original projection-gallery figures.');
    scene.updateMatrixWorld(true);
    const architecture=scene.getObjectByName('Complete architecture - original world origin');
    if(!architecture)throw new Error('Architecture is missing for figure floor shadows.');
    const box=new Box3().setFromObject(figures[0]),at=box.getCenter(new Vector3());
    // Probe source triangles in world space, independent of local axis rotation
    // or the imported floor material's backface-culling settings.
    let floorY=-Infinity;
    architecture.traverse(o=>{if(!(o instanceof Mesh)||!/floor/i.test(o.name))return;
      const p=o.geometry.attributes.position,index=o.geometry.index,count=index?.count??p.count;
      for(let i=0;i<count;i+=3){
        const a=new Vector3().fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(o.matrixWorld);
        const b=new Vector3().fromBufferAttribute(p,index?index.getX(i+1):i+1).applyMatrix4(o.matrixWorld);
        const c=new Vector3().fromBufferAttribute(p,index?index.getX(i+2):i+2).applyMatrix4(o.matrixWorld);
        const d=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);if(Math.abs(d)<1e-8)continue;
        const u=((b.z-c.z)*(at.x-c.x)+(c.x-b.x)*(at.z-c.z))/d;
        const v=((c.z-a.z)*(at.x-c.x)+(a.x-c.x)*(at.z-c.z))/d;
        if(u<0.||v<0.||u+v>1.)continue;
        const y=u*a.y+v*b.y+(1.-u-v)*c.y;
        if(y<=box.min.y+.15&&y>=box.min.y-.35)floorY=Math.max(floorY,y);
      }
    });
    if(!Number.isFinite(floorY))throw new Error('Could not locate the platform under the figures.');
    this.floorY=floorY;
    const maskScene=new Scene(),material=new MeshBasicMaterial({color:0xffffff,side:DoubleSide,depthTest:false,depthWrite:false,toneMapped:false});
    const extent=new Box3();
    for(const figure of figures)figure.traverse(o=>{if(!(o instanceof Mesh))return;
      const geometry=o.geometry.clone(),positions=o.geometry.attributes.position,projected=new Float32Array(positions.count*3);
      for(let i=0;i<positions.count;i++){
        const p=new Vector3().fromBufferAttribute(positions,i).applyMatrix4(o.matrixWorld);
        // Clamp the few sole vertices embedded in the platform to its surface.
        p.y=Math.max(p.y,this.floorY);
        const t=(source.y-this.floorY)/Math.max(.1,source.y-p.y);
        p.sub(source).multiplyScalar(t).add(source);p.y=this.floorY;
        p.toArray(projected,i*3);extent.expandByPoint(p);
      }
      geometry.setAttribute('position',new BufferAttribute(projected,3));geometry.computeBoundingSphere();
      maskScene.add(new Mesh(geometry,material));
    });
    extent.expandByScalar(.18);
    this.bounds.set(extent.min.x,extent.min.z,extent.max.x-extent.min.x,extent.max.z-extent.min.z);
    const camera=new OrthographicCamera(-this.bounds.z/2,this.bounds.z/2,this.bounds.w/2,-this.bounds.w/2,.1,20);
    camera.position.set((extent.min.x+extent.max.x)/2,this.floorY+10,(extent.min.z+extent.max.z)/2);
    camera.up.set(0,0,-1);camera.lookAt(camera.position.x,this.floorY,camera.position.z);
    const savedTarget=renderer.getRenderTarget(),clear=renderer.getClearColor(new Color()).clone(),alpha=renderer.getClearAlpha();
    const viewport=renderer.getViewport(new Vector4()),scissor=renderer.getScissor(new Vector4()),scissorTest=renderer.getScissorTest();
    const autoClear=renderer.autoClear;
    try{
      renderer.setRenderTarget(this.target);renderer.setScissorTest(false);renderer.autoClear=true;renderer.setClearColor(0x000000,1);renderer.clear();renderer.render(maskScene,camera);
    }finally{
      renderer.setRenderTarget(savedTarget);renderer.setClearColor(clear,alpha);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);renderer.autoClear=autoClear;
      maskScene.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose();});material.dispose();
    }
    this.target.texture.name='Projection-gallery figure floor silhouettes';
  }
  dispose(){this.target.dispose();}
}
