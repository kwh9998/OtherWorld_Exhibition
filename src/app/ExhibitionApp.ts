import type { Scene, WebGLRenderer } from 'three';
import { consolidateVegetation } from '../scene/consolidateVegetation';
import { batchArchitecture } from '../scene/batchArchitecture';
import { applyEcosystemDaylight } from '../scene/EcosystemDaylight';
import { NatureLayer } from '../scene/NatureLayer';
import { disposeTextureLoading, refineVisibleTextures } from '../assets/textures';
import { graphicsQuality, mountQualityControl } from '../graphics/GraphicsQuality';
import { DirectionalLight, Group, Mesh, Material, Quaternion, Vector3 } from 'three';
import { createRenderer } from '../graphics/renderer';
import { createInspectionCamera } from '../graphics/camera';
import { createScene } from '../scene/createScene';
import { observeViewport } from '../graphics/resize';
import { Diagnostics } from '../diagnostics/Diagnostics';
import { loadInspectionWall } from '../scene/loadInspectionWall';
import { loadArchitectureBatch } from '../scene/loadArchitectureBatch';
import { CollisionWorld } from '../navigation/CollisionWorld';
import { CAMERA_HEIGHT_OFFSET, WalkingControls } from '../navigation/WalkingControls';
import { ExhibitionLighting } from '../graphics/ExhibitionLighting';
import { ContactShadows } from '../graphics/ContactShadows';
import { prepareScene, yieldToBrowser } from '../graphics/prepareGraphics';
import { loadTreeRingArtworks } from '../scene/loadTreeRingArtworks';
import { addUpperGalleryRings } from '../scene/addUpperGalleryRings';
import { loadExhibitionContent } from '../scene/loadExhibitionContent';
import { WallProjection } from '../media/WallProjection';
import { ExhibitionInteractions } from '../interactions/ExhibitionInteractions';
import { ChapterStorytelling } from '../storytelling/ChapterStorytelling';

const ENTRANCE_RIGHT_SHIFT = 0.38; // Metres; centres the entrance poster without changing the view direction.

export class ExhibitionApp {
  private readonly renderer = createRenderer();
  private readonly scene = createScene();
  private readonly inspection = createInspectionCamera(this.renderer.domElement);
  private readonly diagnostics = new Diagnostics();
  private readonly stopObserving: () => void;
  private readonly disposeQualityControl=mountQualityControl();
  private lastStatistics=0;
  private detailBusy=false;
  private detailPosition=new Vector3();
  private detailRotation=new Quaternion();
  private lastDetailCheck=0;
  private detailPanel='';
  private modelLoaded = false;
  private disposed = false;
  private viewSelector?: HTMLSelectElement;
  private walking?: WalkingControls;
  private disposeModelTextures?: () => void;
  private lighting?: ExhibitionLighting;
  private contactShadows?: ContactShadows;
  private artworks?: Awaited<ReturnType<typeof loadTreeRingArtworks>>;
  private content?: Awaited<ReturnType<typeof loadExhibitionContent>>;
  private waterReflectionPending=false;
  private projection?: WallProjection;
  private interactions?: ExhibitionInteractions;
  private nature?: NatureLayer;
  private localIntro?:{dispose():void;updateReflections(scene:Scene,renderer:WebGLRenderer,camera:import('three').PerspectiveCamera,time:number):void};
  private localUnrealUpdates?:{dispose():void;update(position:Vector3):Promise<import('three').Object3D[]>};
  private lastNatureShadow=0;
  private storytelling?:ChapterStorytelling;

  constructor(private readonly container: HTMLElement, private readonly status: HTMLElement,
    private readonly startupProgress:(value:number,label:string)=>void = () => {}) {
    container.append(this.renderer.domElement);
    this.stopObserving = observeViewport(container, this.renderer, this.inspection.camera);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  private readonly onContextLost = () => {
    this.container.dataset.ready = 'false';
    this.status.hidden = false;
    this.status.textContent = 'Graphics context lost. Reload the page to restart the scene.';
    this.status.classList.add('status-error');
    this.renderer.setAnimationLoop(null);
  };

  start(): void {
    this.startupProgress(2, 'Preparing the gallery...');
    this.status.textContent = 'Loading exported Unreal architecture...';
    void this.loadWall();
    this.renderer.setAnimationLoop((time: number) => {
      // Do not compile/render temporary lighting and partially assembled meshes.
      // The final scene is warmed once below before advertising readiness.
      if(!this.modelLoaded)return;
      this.diagnostics.begin();
      const entered = !document.querySelector<HTMLElement>('#app')!.inert;
      // Temporary welcome blur must not lower the visitor's automatic scene quality.
      graphicsQuality.sample(time,entered&&this.container.dataset.exhibitPanel!=='open'&&this.container.dataset.designInsightsOpen!=='true');
      if (entered && this.inspection.controls.enabled) this.inspection.controls.update();
      if (entered) { this.walking?.update(time); this.interactions?.update(time); this.storytelling?.update(time); }
      if(entered&&this.localUnrealUpdates)void this.localUnrealUpdates.update(this.inspection.camera.position).then(added=>{
        if(!this.disposed&&added.length){this.lighting?.refreshShadows(added);this.container.dataset.relationshipDetails=this.content?.wrapper.userData.relationshipDetails;this.container.dataset.individualityDetails=this.content?.wrapper.userData.individualityDetails;}
      }).catch(error=>console.warn('Relationship details postponed.',error));
      if(time-this.lastDetailCheck>750&&!this.detailBusy){
        this.lastDetailCheck=time;
        const camera=this.inspection.camera,panel=`${this.container.dataset.exhibitPanel??''}|${this.container.dataset.selectedExhibit??''}`;
        if(camera.position.distanceToSquared(this.detailPosition)>.16||camera.quaternion.angleTo(this.detailRotation)>.15||panel!==this.detailPanel){
          this.detailPosition.copy(camera.position);this.detailRotation.copy(camera.quaternion);this.detailPanel=panel;
          this.detailBusy=true;
          void refineVisibleTextures(this.scene,camera,false,this.interactions?.selectedObject??this.interactions?.hoveredTree).then(changed=>{
            if(!this.disposed&&changed.length)this.lighting?.refreshShadows(changed);
          }).catch(error=>console.warn('Texture detail postponed.',error)).finally(()=>{this.detailBusy=false;});
        }
      }
      this.contactShadows?.setHoveredTree(this.interactions?.hoveredTree);
      const shadowChanges=this.interactions?.takeShadowChanges(time/1000);
      if(shadowChanges?.length)this.lighting?.refreshShadows(shadowChanges);
      this.content?.update(this.interactions?.elapsed??time/1000);
      this.nature?.update(time/1000);
      if(this.nature&&time-this.lastNatureShadow>1000){this.lighting?.refreshShadows(this.nature.banners);this.lastNatureShadow=time;}
      if (entered) this.projection?.updateVisibility(this.inspection.camera.position);
      this.lighting?.update(this.inspection.camera);
      if(entered&&this.waterReflectionPending&&this.inspection.camera.position.x< -8&&this.inspection.camera.position.y>-.8){
        this.waterReflectionPending=false;
        this.content?.captureWaterReflection(this.scene,this.renderer);
        this.container.dataset.waterReflection='ready';
      }
      if(this.lighting&&time-this.lastStatistics>250){this.container.dataset.lightingStatistics=JSON.stringify(this.lighting.statistics);this.lastStatistics=time;}
      this.localIntro?.updateReflections(this.scene,this.renderer,this.inspection.camera,time);
      this.renderer.info.reset();
      if(this.contactShadows)this.contactShadows.render();
      else this.renderer.render(this.scene, this.inspection.camera);
      this.diagnostics.end(this.renderer, time);
      this.container.dataset.ready = 'true';
      this.status.hidden = this.modelLoaded;
    });
  }

  private async loadWall(): Promise<void> {
    try {
      const singleWall = new URLSearchParams(location.search).get('scene') === 'wall';
      const complete = !singleWall && new URLSearchParams(location.search).get('scene') !== 'batch';
      const model = await (singleWall ? loadInspectionWall() : loadArchitectureBatch(complete, Math.min(8,this.renderer.capabilities.getMaxAnisotropy()),
        (done,total)=>this.startupProgress(4+44*done/total, 'Loading the gallery...')));
      this.startupProgress(50, 'Preparing the architecture...');
      if (this.disposed) {
        model.wrapper.traverse(object => {
          if (object instanceof Mesh) {
            object.geometry.dispose();
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            materials.forEach(material => material.dispose());
          }
        });
        if ('disposeTextures' in model && typeof model.disposeTextures === 'function') model.disposeTextures();
        return;
      }
      const cube = this.scene.getObjectByName('Temporary inspection cube');
      if (cube) cube.visible = false;
      if (complete) for (const name of ['Temporary inspection ground', 'Temporary inspection grid']) {
        const helper = this.scene.getObjectByName(name);
        if (helper) helper.visible = false;
      }
      this.scene.add(model.wrapper);
      // The room is much larger than the initial cube; its overview must stay clear.
      this.scene.fog = null;
      const span = Math.max(model.size.x, model.size.y, model.size.z);
      this.scene.traverse(object => {
        if (!(object instanceof DirectionalLight) || !object.castShadow) return;
        object.position.set(-span, span * 1.5, span);
        const shadowCamera = object.shadow.camera;
        shadowCamera.left = shadowCamera.bottom = -span;
        shadowCamera.right = shadowCamera.top = span;
        shadowCamera.far = span * 6;
        shadowCamera.updateProjectionMatrix();
      });
      const { camera, controls } = this.inspection;
      const architecture = !singleWall ? model as Awaited<ReturnType<typeof loadArchitectureBatch>> : undefined;
      if(complete&&new URLSearchParams(location.search).get('artworks')!=='off') {
        this.status.textContent='Loading tree-ring artworks...';
        this.startupProgress(52, 'Loading the artworks...');
        const artworks=await loadTreeRingArtworks(Math.min(8,this.renderer.capabilities.getMaxAnisotropy()),
          (done,total)=>this.startupProgress(52+10*done/total, 'Loading the artworks...'));
        if(this.disposed){artworks.dispose();return;}
        const added=addUpperGalleryRings(artworks.wrapper,model.wrapper);
        artworks.statistics.objects+=added.objects;artworks.statistics.meshes+=added.meshes;artworks.statistics.triangles+=added.triangles;
        this.artworks=artworks;this.scene.add(artworks.wrapper);
        this.container.dataset.artworkStatistics=JSON.stringify(artworks.statistics);
      }
      if(complete&&new URLSearchParams(location.search).get('content')!=='off') {
        this.startupProgress(65, 'Preparing plants and exhibition details...');
        const content=await loadExhibitionContent(Math.min(8,this.renderer.capabilities.getMaxAnisotropy()),text=>{this.status.textContent=text;},
          (done,total)=>this.startupProgress(65+15*done/total, 'Loading plants and exhibition details...'),true);
        if(this.disposed){content.dispose();return;}
        this.content=content;this.scene.add(content.wrapper);this.container.dataset.contentStatistics=JSON.stringify(content.statistics);
        this.startupProgress(81, 'Preparing natural floor details and fabric...');
        this.nature=await NatureLayer.create(model.wrapper,content.wrapper,Math.min(8,this.renderer.capabilities.getMaxAnisotropy()));
        if(this.disposed){this.nature.dispose();return;}
        this.scene.add(this.nature.wrapper);this.container.dataset.natureStatistics=JSON.stringify(this.nature.statistics);
        { // Shared saved Unreal revisions in local and public builds.
          const {LocalIntro}=await import('../scene/LocalIntro');
          this.localIntro=await LocalIntro.create(model.wrapper,content.wrapper,Math.min(8,this.renderer.capabilities.getMaxAnisotropy()));
          this.container.dataset.localIntro=JSON.stringify(model.wrapper.userData.localIntro);
          const {LocalUnrealUpdates}=await import('../scene/LocalUnrealUpdates');
          this.localUnrealUpdates=await LocalUnrealUpdates.create(content.wrapper,content.solids,content.materials,Math.min(8,this.renderer.capabilities.getMaxAnisotropy()));
          this.container.dataset.localUnrealUpdates=JSON.stringify(content.wrapper.userData.localUnrealUpdates);
        }
        this.projection=await WallProjection.create(model.wrapper,content.manifest);
        if(this.disposed){this.projection.dispose();return;}
      }
      if(this.content)applyEcosystemDaylight(model.wrapper,this.content.wrapper);
      // Build render proxies before the first shadow/reflection upload. Source
      // meshes remain in the hierarchy and are still used for exact collision.
      if(this.content&&!new URLSearchParams(location.search).has('noBatch')){
        this.container.dataset.renderBatches=JSON.stringify(batchArchitecture(model.wrapper,this.content.manifest.projectionReceivers));
        this.container.dataset.vegetationBatches=JSON.stringify(consolidateVegetation(this.content.wrapper));
      }
      if(complete&&new URLSearchParams(location.search).get('lighting')!=='inspection') {
        this.startupProgress(84, 'Preparing the lighting...');
        this.lighting=await ExhibitionLighting.load(this.scene,this.renderer,model.wrapper,this.content?7:5);
        if(this.disposed){this.lighting.dispose();return;}
        this.container.dataset.lighting='source';
        if(new URLSearchParams(location.search).get('contactShadows')!=='off')this.contactShadows=new ContactShadows(this.renderer,this.scene,this.inspection.camera,this.projection);
        this.container.dataset.contactShadows=this.contactShadows?'leaf-alpha aware denoised GTAO, 0.28m radius':'off';
        this.container.dataset.atmosphere=this.contactShadows&&new URLSearchParams(location.search).get('atmosphere')!=='off'?'64-step depth and sun-shadow aware scattering':'off';
      } else this.container.dataset.lighting='inspection';
      this.disposeModelTextures = architecture?.disposeTextures;
      const centre = architecture?.centre ?? new Vector3(0, model.size.y / 2, 0);
      const heightFit = model.size.y / (2 * Math.tan(camera.fov * Math.PI / 360));
      const widthFit = Math.hypot(model.size.x, model.size.z) / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
      const distance = Math.max(heightFit, widthFit) * (singleWall ? 1.65 : 1.25);
      controls.target.copy(centre);
      camera.position.copy(centre).add(new Vector3(distance * 0.45, distance * (singleWall ? 0.35 : 0.8), distance));
      camera.far = Math.max(100, distance * 10);
      camera.updateProjectionMatrix();
      controls.minDistance = 0.5;
      controls.maxDistance = distance * 3;
      controls.update();
      if (complete && architecture?.cameraReference) {
        const reference = architecture.cameraReference;
        const entranceForward = new Vector3(1,0,0).applyQuaternion(new Quaternion().fromArray(reference.playerStart.rotation));
        const entranceOffset = entranceForward.clone().cross(new Vector3(0,1,0)).normalize().multiplyScalar(ENTRANCE_RIGHT_SHIFT);
        camera.near = 0.03;
        controls.maxPolarAngle = Math.PI - 0.01;
        controls.minDistance = 0.1;
        const selector = document.createElement('select');
        selector.className = 'view-selector';
        selector.setAttribute('aria-label', 'Viewpoint');
        for (const [value,label] of [['player','Entrance'],['turntable','Years — Tree rings'],['plants','Interactive Plant Growing'],['projection','We are Entanglement'],['water','The mediated motion']]) {
          const option = document.createElement('option'); option.value = value; option.textContent = label; selector.append(option);
        }
        const applyView = () => {
          const view = selector.value;
          const source = view === 'atrium' ? reference.atriumCamera : reference.playerStart;
          controls.enableDamping = false;
          controls.update();
          camera.userData.horizontalFov = view === 'overview' ? 70 : source.horizontalFov;
          camera.fov = 2 * Math.atan(Math.tan(camera.userData.horizontalFov * Math.PI / 360) / camera.aspect) * 180 / Math.PI;
          if (view === 'overview') {
            camera.position.copy(centre).add(new Vector3(distance * 0.45,distance * 0.8,distance));
            controls.target.copy(centre);
          } else if (view === 'water') {
            camera.position.set(-15.5,1.6,-3.65); controls.target.set(-31,1.6,-3.65);
          } else if (view === 'turntable') {
            camera.position.set(-2.45,-2.2,-0.5); controls.target.set(-3,-2.5,-3.5);
          } else if (view === 'plants') {
            camera.position.set(3.5,1.58,3);controls.target.set(7,1.25,2.5);
          } else if (view === 'projection') {
            camera.position.set(10.3,1.8,-5.3);controls.target.set(13,1.5,-7);
          } else {
            camera.position.fromArray(source.translation);
            if (view === 'player') camera.position.add(entranceOffset);
            const forward = new Vector3(1,0,0).applyQuaternion(new Quaternion().fromArray(source.rotation));
            controls.target.copy(camera.position).addScaledVector(forward,3);
          }
          if(view!=='overview'){
            camera.position.y+=CAMERA_HEIGHT_OFFSET;
            controls.target.y+=CAMERA_HEIGHT_OFFSET;
          }
          camera.updateProjectionMatrix();
          controls.update(); controls.enableDamping = true;
          controls.enabled = view === 'overview';
          this.inspection.look.enabled = view !== 'overview';
          this.container.dataset.view = view;
          this.container.dataset.cameraPosition = JSON.stringify(camera.position.toArray());
          this.container.dataset.horizontalFov = String(camera.userData.horizontalFov);
        };
        selector.value = new URLSearchParams(location.search).get('view') ?? 'player';
        if (!selector.value) selector.value = 'player';
        selector.addEventListener('change',applyView);
        document.querySelector('#app')!.append(selector);
        this.viewSelector = selector;
        applyView();
        this.status.textContent = 'Preparing walking collision...';
        this.startupProgress(90, 'Preparing your route through the exhibition...');
        const collisionSources=new Group();collisionSources.add(model.wrapper.clone(true));
        if(this.content)collisionSources.add(this.content.solids);
        const world = await CollisionWorld.create(collisionSources);
        this.container.dataset.collisionTimings=JSON.stringify(world.timings);
        if (this.disposed) { world.dispose(); return; }
        const startEye = new Vector3().fromArray(reference.playerStart.translation).add(entranceOffset);
        const startForward = entranceForward;
        this.walking = new WalkingControls(camera, controls, this.inspection.look, this.renderer.domElement, world, this.container, selector,
          startEye, startEye.clone().addScaledVector(startForward, 3), reference.playerStart.horizontalFov);
        // Development-only access for deterministic route checks using the real collision world.
        if(this.content&&this.projection){
          this.interactions=new ExhibitionInteractions(camera,this.renderer.domElement,model.wrapper,this.content.wrapper,this.artworks?.wrapper,this.projection,selector,this.container);
          this.lighting?.update(camera);
          this.status.textContent='Preparing water reflections...';
          this.startupProgress(94, 'Preparing reflections...');
          this.waterReflectionPending=true;
          if(camera.position.x< -8&&camera.position.y>-.8){
            await this.renderer.compileAsync(this.scene,camera);
            if(this.disposed)return;
            this.content.captureWaterReflection(this.scene,this.renderer);this.waterReflectionPending=false;
          }
          this.container.dataset.waterReflection=this.waterReflectionPending?'deferred':'ready';
        }
        this.storytelling=new ChapterStorytelling(model.wrapper,camera,this.container,()=>this.walking!.motor.eyeHeight+CAMERA_HEIGHT_OFFSET,open=>{
          this.walking?.setReadingPanelOpen(open);this.container.dataset.designInsightsOpen=String(open);
        },this.interactions?.exhibits.filter(exhibit=>exhibit.type==='plant').map(exhibit=>exhibit.object));
        if (import.meta.env.DEV) Object.assign(window, { __exhibitionNavigation: { world, motor: this.walking.motor, camera, orbit: controls, architecture: model.wrapper, artworks: this.artworks?.wrapper, content:this.content?.wrapper, interactions:this.interactions, projection:this.projection, lighting:this.lighting, quality:graphicsQuality, storytelling:this.storytelling } });
      }
      this.status.textContent='Preparing exhibition detail...';
      this.startupProgress(96, 'Finishing exhibition details...');
      const detailed=await refineVisibleTextures(this.scene,this.inspection.camera,true);
      if(this.disposed)return;
      if(detailed.length){this.lighting?.refreshShadows(detailed);this.lighting?.update(this.inspection.camera);}
      this.detailPosition.copy(this.inspection.camera.position);this.detailRotation.copy(this.inspection.camera.quaternion);
      this.detailPanel=`${this.container.dataset.exhibitPanel??''}|${this.container.dataset.selectedExhibit??''}`;
      this.status.textContent='Preparing final graphics...';
      this.startupProgress(98, 'Preparing the final view...');
      const programsBefore=this.renderer.info.programs?.length??0;
      if(this.contactShadows)await this.contactShadows.prepare();
      else await prepareScene(this.renderer,this.scene,this.inspection.camera,this.scene);
      if(this.disposed)return;
      await yieldToBrowser();
      const programsPrepared=this.renderer.info.programs?.length??0,drawStarted=performance.now();
      if(this.contactShadows)this.contactShadows.render();else this.renderer.render(this.scene,this.inspection.camera);
      this.container.dataset.graphicsPreparation=JSON.stringify({programsBefore,programsPrepared,programsAfter:this.renderer.info.programs?.length??0,firstDrawMs:performance.now()-drawStarted,parallelCompile:this.renderer.extensions.has('KHR_parallel_shader_compile'),coldPrograms:this.renderer.info.programs?.slice(programsPrepared).map(p=>p.name)});
      this.modelLoaded = true;
      this.container.dataset.modelState = 'loaded';
      this.container.dataset.modelMeshes = String(model.meshes);
      this.container.dataset.modelTriangles = String(model.triangles);
      this.container.dataset.batch = singleWall ? 'test_wall' : complete ? 'complete_architecture' : 'architecture_001';
      this.container.dataset.objectCount = String(architecture?.objectCount ?? 1);
      this.container.dataset.assetCount = String(architecture?.assetCount ?? 1);
      this.container.dataset.materials = architecture?.materialStatistics ? 'source' : 'plain';
      if (architecture?.materialStatistics) this.container.dataset.materialStatistics = JSON.stringify(architecture.materialStatistics);
      document.querySelector('.scene-label')!.textContent = singleWall ? 'WC divider 00' : complete ? 'Exhibition - complete structure' : 'Right blue room - architecture';
      document.querySelector('.scene-note')!.textContent = `${model.meshes} separate meshes · ${model.triangles.toLocaleString()} triangles · ${architecture?.materialStatistics ? 'source-based architectural materials' : 'plain export materials'}`;
      if(this.artworks) {
        document.querySelector('.scene-label')!.textContent='Exhibition - architecture and tree-ring artworks';
        document.querySelector('.scene-note')!.textContent=`${model.meshes} architectural meshes + ${this.artworks.statistics.objects} artworks · ${(model.triangles+this.artworks.statistics.triangles).toLocaleString()} triangles`;
      }
      if(this.content){
        document.querySelector('.scene-label')!.textContent='Exhibition - review build';
        document.querySelector('.scene-note')!.textContent=`Architecture · Artworks · ${this.content.statistics.vegetationInstances.toLocaleString()} plants and ivy instances · Interactive studies`;
      }
    } catch (error) {
      console.error('Exported architecture could not load.', error);
      this.container.dataset.modelState = 'error';
      this.status.textContent = 'The exported architecture could not load. Check the model files and browser console.';
      this.status.classList.add('status-error');
    }
  }

  dispose(): void {
    this.disposed = true;
    this.disposeQualityControl();
    this.viewSelector?.remove();
    this.storytelling?.dispose();
    this.walking?.dispose();
    this.interactions?.dispose();
    this.projection?.dispose();
    this.lighting?.dispose();
    this.contactShadows?.dispose();
    if (import.meta.env.DEV) Reflect.deleteProperty(window, '__exhibitionNavigation');
    this.renderer.setAnimationLoop(null);
    this.stopObserving();
    this.inspection.controls.dispose();
    this.inspection.look.dispose();
    this.diagnostics.dispose();
    const materials = new Set<Material>();
    this.scene.traverse(object => {
      if ('geometry' in object) (object as Mesh).geometry.dispose();
      if ('material' in object) {
        const material = (object as Mesh).material;
        for (const item of Array.isArray(material) ? material : [material]) materials.add(item);
      }
      if (object instanceof DirectionalLight) object.shadow.dispose();
    });
    materials.forEach(material => material.dispose());
    this.disposeModelTextures?.();
    this.artworks?.disposeTextures();
    this.content?.dispose();
    this.nature?.dispose();
    this.localIntro?.dispose();
    this.localUnrealUpdates?.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.dispose();
    disposeTextureLoading();
    this.renderer.domElement.remove();
  }
}
