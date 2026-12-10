import RAPIER from '@dimforge/rapier3d-compat';
import { ROAD_HALF_WIDTH } from './road';

/**
 * Fixed-timestep Rapier 3D physics world for car & road boundary collision,
 * decoupled from the Three.js rendering loop.
 */
export class PhysicsWorld {
  private world: RAPIER.World | null = null;
  private carBody: RAPIER.RigidBody | null = null;
  private leftCurbBody: RAPIER.RigidBody | null = null;
  private rightCurbBody: RAPIER.RigidBody | null = null;
  private accumulator = 0;
  private readonly fixedDt = 1 / 60;

  public async init(): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });

    const carDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.7, 0);
    this.carBody = this.world.createRigidBody(carDesc);
    const carCol = RAPIER.ColliderDesc.cuboid(0.95, 0.7, 1.9);
    this.world.createCollider(carCol, this.carBody);

    const leftDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(-ROAD_HALF_WIDTH - 0.5, 0.5, 0);
    this.leftCurbBody = this.world.createRigidBody(leftDesc);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 1.0, 20.0), this.leftCurbBody);

    const rightDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(ROAD_HALF_WIDTH + 0.5, 0.5, 0);
    this.rightCurbBody = this.world.createRigidBody(rightDesc);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 1.0, 20.0), this.rightCurbBody);
  }

  public syncPlayer(localX: number, y: number, z: number): void {
    if (!this.carBody || !this.leftCurbBody || !this.rightCurbBody) return;
    this.carBody.setNextKinematicTranslation({ x: localX, y: y + 0.7, z });
    this.leftCurbBody.setNextKinematicTranslation({ x: -ROAD_HALF_WIDTH - 0.5, y: y + 0.5, z });
    this.rightCurbBody.setNextKinematicTranslation({ x: ROAD_HALF_WIDTH + 0.5, y: y + 0.5, z });
  }

  public step(dt: number): void {
    if (!this.world) return;
    this.accumulator += Math.min(dt, 0.1);
    while (this.accumulator >= this.fixedDt) {
      this.world.step();
      this.accumulator -= this.fixedDt;
    }
  }

  public dispose(): void {
    if (this.world) {
      this.world.free();
      this.world = null;
    }
  }
}
