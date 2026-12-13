"use client";

import { useEffect, useRef } from "react";

type Species = "electron" | "ion";

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  species: Species;
  debugHitFrames: number;
};

type PlasmaSettings = {
  temperature: number;
  density: number;
  meanIonization: number;
};

const BASE_PARTICLE_COUNT = 84;
const BASE_MAX_SPEED = 1.8;
const COULOMB_STRENGTH = 0.026;
const COULOMB_RANGE = 170;
const COULOMB_SOFTENING = 48;
const ION_MASS = 8.25;
const COLLISION_RESTITUTION = 1.0;
const COLLISION_SLOP = 0.01;
const COLLISION_PASSES = 2;
const PHYSICS_SUBSTEPS = 2;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const SMALL_VIEWPORT_QUERY = "(max-width: 760px), (max-height: 620px)";

const DEFAULT_PLASMA_SETTINGS: PlasmaSettings = {
  temperature: 2.3,
  density: 0.8,
  meanIonization: 5
};

declare global {
  interface Window {
    __PARTICLE_DEBUG__?: boolean;
  }
}

function randomInRange(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

function getMass(particle: Particle): number {
  if (particle.species === "ion") {
    return ION_MASS;
  }
  return 1;
}

function getCharge(particle: Particle, settings: PlasmaSettings): number {
  return particle.species === "ion" ? settings.meanIonization : -1;
}

function getTemperatureEffect(settings: PlasmaSettings): number {
  return Math.pow(settings.temperature, 1.55);
}

function getDensityEffect(settings: PlasmaSettings): number {
  return Math.pow(settings.density, 1.28);
}

function getMaxSpeed(settings: PlasmaSettings): number {
  return BASE_MAX_SPEED * getTemperatureEffect(settings);
}

function getThermalScale(particle: Particle, settings: PlasmaSettings): number {
  const base = Math.sqrt(getTemperatureEffect(settings));
  return particle.species === "ion" ? base / Math.sqrt(ION_MASS / 2) : base * 1.45;
}

function capSpeed(particle: Particle, settings: PlasmaSettings): boolean {
  const speed = Math.hypot(particle.vx, particle.vy);
  const speciesScale = particle.species === "ion" ? 0.68 : 1.25;
  const maxSpeed = getMaxSpeed(settings) * speciesScale;
  if (speed <= maxSpeed || speed === 0) {
    return false;
  }
  const scale = maxSpeed / speed;
  particle.vx *= scale;
  particle.vy *= scale;
  return true;
}

function createParticle(width: number, height: number, settings: PlasmaSettings, species: Species): Particle {
  const radius = species === "ion" ? randomInRange(2.15, 3.05) : randomInRange(0.95, 1.45);
  const velocityScale = getThermalScale({ species, x: 0, y: 0, vx: 0, vy: 0, radius, debugHitFrames: 0 }, settings);

  return {
    x: randomInRange(radius, Math.max(radius, width - radius)),
    y: randomInRange(radius, Math.max(radius, height - radius)),
    vx: randomInRange(-0.38, 0.38) * velocityScale,
    vy: randomInRange(-0.38, 0.38) * velocityScale,
    radius,
    species,
    debugHitFrames: 0
  };
}

export function ParticleCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const settingsRef = useRef<PlasmaSettings>(DEFAULT_PLASMA_SETTINGS);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const particles: Particle[] = [];
    let width = 0;
    let height = 0;
    let rafId: number | null = null;
    let running = false;
    let lastEnergyLogAt = 0;
    let lastOverlapLogAt = 0;
    let previousTemperatureEffect = getTemperatureEffect(settingsRef.current);
    let prefersReducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    let compactViewport = window.matchMedia(SMALL_VIEWPORT_QUERY).matches;

    const isDebugEnabled = () => typeof window !== "undefined" && window.__PARTICLE_DEBUG__ === true;

    const getPalette = () => {
      const night = document.body.classList.contains("night");
      return {
        electron: night
          ? { r: 160, g: 221, b: 211, a: 0.78 }
          : { r: 49, g: 92, b: 60, a: 0.62 },
        ion: night
          ? { r: 183, g: 207, b: 135, a: 0.48 }
          : { r: 124, g: 90, b: 58, a: 0.34 }
      };
    };

    const getParticleBudgetScale = () => (compactViewport ? 0.58 * 0.8 : 1);
    const getSubsteps = () => (compactViewport ? 1 : PHYSICS_SUBSTEPS);

    const targetIonCount = () =>
      Math.round((BASE_PARTICLE_COUNT / 2) * getDensityEffect(settingsRef.current) * getParticleBudgetScale());
    const targetElectronCount = () => Math.round(targetIonCount() * settingsRef.current.meanIonization);

    const countSpecies = (species: Species) =>
      particles.reduce((count, particle) => count + (particle.species === species ? 1 : 0), 0);

    const removeSpecies = (species: Species) => {
      const index = particles.findIndex((particle) => particle.species === species);
      if (index >= 0) {
        particles.splice(index, 1);
      }
    };

    const syncParticlePopulation = () => {
      const targetIons = targetIonCount();
      const targetElectrons = targetElectronCount();
      let ionCount = countSpecies("ion");
      let electronCount = countSpecies("electron");

      while (ionCount < targetIons) {
        particles.push(createParticle(width, height, settingsRef.current, "ion"));
        ionCount += 1;
      }
      while (ionCount > targetIons) {
        removeSpecies("ion");
        ionCount -= 1;
      }

      while (electronCount < targetElectrons) {
        particles.push(createParticle(width, height, settingsRef.current, "electron"));
        electronCount += 1;
      }
      while (electronCount > targetElectrons) {
        removeSpecies("electron");
        electronCount -= 1;
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (particles.length === 0) {
        syncParticlePopulation();
        return;
      }

      for (const particle of particles) {
        particle.x = Math.min(Math.max(particle.radius, particle.x), width - particle.radius);
        particle.y = Math.min(Math.max(particle.radius, particle.y), height - particle.radius);
      }
    };

    const applyTemperatureChange = () => {
      const nextTemperatureEffect = getTemperatureEffect(settingsRef.current);
      if (nextTemperatureEffect === previousTemperatureEffect) return;

      const scale = Math.sqrt(nextTemperatureEffect / previousTemperatureEffect);
      for (const particle of particles) {
        particle.vx *= scale;
        particle.vy *= scale;
      }
      previousTemperatureEffect = nextTemperatureEffect;
    };

    const applyCoulombForces = () => {
      const settings = settingsRef.current;
      const rangeSq = COULOMB_RANGE * COULOMB_RANGE;

      for (let i = 0; i < particles.length; i += 1) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j += 1) {
          const b = particles[j];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let distanceSq = dx * dx + dy * dy;

          if (distanceSq > rangeSq) continue;

          if (distanceSq === 0) {
            dx = randomInRange(-0.001, 0.001);
            dy = randomInRange(-0.001, 0.001);
            distanceSq = dx * dx + dy * dy;
          }

          const distance = Math.sqrt(distanceSq);
          const softenedDistanceSq = distanceSq + (COULOMB_SOFTENING * COULOMB_SOFTENING);
          const falloff = 1 - distanceSq / rangeSq;
          const chargeProduct = getCharge(a, settings) * getCharge(b, settings);
          const force = (-COULOMB_STRENGTH * chargeProduct * falloff) / softenedDistanceSq;
          const forceX = force * (dx / distance);
          const forceY = force * (dy / distance);
          const massA = getMass(a);
          const massB = getMass(b);

          a.vx += forceX / massA;
          a.vy += forceY / massA;
          b.vx -= forceX / massB;
          b.vy -= forceY / massB;
        }
      }
    };

    const resolveParticleCollisions = (now: number) => {
      const debug = isDebugEnabled();

      for (let pass = 0; pass < COLLISION_PASSES; pass += 1) {
        for (let i = 0; i < particles.length; i += 1) {
          const a = particles[i];
          for (let j = i + 1; j < particles.length; j += 1) {
            const b = particles[j];

            let dx = a.x - b.x;
            let dy = a.y - b.y;
            const minDistance = a.radius + b.radius;
            const minDistanceSq = minDistance * minDistance;
            let distanceSq = dx * dx + dy * dy;

            if (distanceSq > minDistanceSq) continue;

            if (distanceSq === 0) {
              dx = randomInRange(-0.001, 0.001);
              dy = randomInRange(-0.001, 0.001);
              distanceSq = dx * dx + dy * dy;
            }

            const distance = Math.sqrt(distanceSq);
            const nx = dx / distance;
            const ny = dy / distance;

            const massA = getMass(a);
            const massB = getMass(b);
            const invMassA = 1 / massA;
            const invMassB = 1 / massB;
            const invMassSum = invMassA + invMassB;

            const rvx = a.vx - b.vx;
            const rvy = a.vy - b.vy;
            const vNormal = rvx * nx + rvy * ny;

            if (vNormal < 0) {
              const impulseMagnitude = (-(1 + COLLISION_RESTITUTION) * vNormal) / invMassSum;
              const impulseX = impulseMagnitude * nx;
              const impulseY = impulseMagnitude * ny;

              a.vx += impulseX * invMassA;
              a.vy += impulseY * invMassA;
              b.vx -= impulseX * invMassB;
              b.vy -= impulseY * invMassB;
            }

            const overlap = minDistance - distance;
            if (overlap > 0) {
              const correctedOverlap = Math.max(overlap - COLLISION_SLOP, 0);
              if (correctedOverlap > 0) {
                const moveA = correctedOverlap * (invMassA / invMassSum);
                const moveB = correctedOverlap * (invMassB / invMassSum);
                a.x += nx * moveA;
                a.y += ny * moveA;
                b.x -= nx * moveB;
                b.y -= ny * moveB;
              }
            }

            if (debug) {
              a.debugHitFrames = Math.max(a.debugHitFrames, 4);
              b.debugHitFrames = Math.max(b.debugHitFrames, 4);

              const postDx = a.x - b.x;
              const postDy = a.y - b.y;
              const postDistance = Math.hypot(postDx, postDy);
              if (postDistance < minDistance - COLLISION_SLOP && now - lastOverlapLogAt > 1000) {
                console.warn(
                  `[particle-debug] overlap persists i=${i} j=${j} rem=${(minDistance - postDistance).toFixed(4)}`
                );
                lastOverlapLogAt = now;
              }
            }
          }
        }
      }
    };

    const drawFrame = () => {
      const now = performance.now();
      const debug = isDebugEnabled();
      const palette = getPalette();
      context.clearRect(0, 0, width, height);
      applyTemperatureChange();
      syncParticlePopulation();

      const substeps = getSubsteps();

      for (let step = 0; step < substeps; step += 1) {
        applyCoulombForces();

        for (const particle of particles) {
          particle.x += particle.vx / substeps;
          particle.y += particle.vy / substeps;
        }

        for (const particle of particles) {
          if (particle.x - particle.radius <= 0) {
            particle.x = particle.radius;
            particle.vx = Math.abs(particle.vx);
          } else if (particle.x + particle.radius >= width) {
            particle.x = width - particle.radius;
            particle.vx = -Math.abs(particle.vx);
          }

          if (particle.y - particle.radius <= 0) {
            particle.y = particle.radius;
            particle.vy = Math.abs(particle.vy);
          } else if (particle.y + particle.radius >= height) {
            particle.y = height - particle.radius;
            particle.vy = -Math.abs(particle.vy);
          }
        }

        resolveParticleCollisions(now);
      }

      let capHits = 0;
      for (const particle of particles) {
        if (capSpeed(particle, settingsRef.current)) {
          capHits += 1;
        }
      }

      for (const particle of particles) {
        const color = particle.species === "ion" ? palette.ion : palette.electron;
        context.beginPath();
        context.fillStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${color.a})`;
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fill();

        if (particle.species === "ion") {
          context.beginPath();
          context.fillStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${Math.min(0.16, color.a)})`;
          context.arc(particle.x, particle.y, particle.radius * 0.72, 0, Math.PI * 2);
          context.fill();

          context.beginPath();
          context.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${Math.min(0.32, color.a)})`;
          context.lineWidth = 1;
          context.arc(particle.x, particle.y, particle.radius + 4.6, 0, Math.PI * 2);
          context.stroke();
        }

        if (debug && particle.debugHitFrames > 0) {
          const ringAlpha = Math.min(1, particle.debugHitFrames / 4) * 0.7;
          context.beginPath();
          context.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${ringAlpha})`;
          context.lineWidth = 1.2;
          context.arc(particle.x, particle.y, particle.radius + 2.4, 0, Math.PI * 2);
          context.stroke();
          particle.debugHitFrames -= 1;
        }
      }

      if (debug && now - lastEnergyLogAt > 1000) {
        let kineticEnergy = 0;
        for (const particle of particles) {
          const mass = getMass(particle);
          kineticEnergy += 0.5 * mass * (particle.vx * particle.vx + particle.vy * particle.vy);
        }
        console.debug(`[particle-debug] KE=${kineticEnergy.toFixed(4)} cap_hits=${capHits}`);
        lastEnergyLogAt = now;
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    const start = () => {
      if (running || document.hidden || prefersReducedMotion) return;
      running = true;
      rafId = window.requestAnimationFrame(drawFrame);
    };

    const stop = () => {
      running = false;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    };

    const handleMotionPreferenceChange = (event: MediaQueryListEvent) => {
      prefersReducedMotion = event.matches;
      if (prefersReducedMotion) {
        stop();
        context.clearRect(0, 0, width, height);
      } else {
        start();
      }
    };

    const handleViewportBudgetChange = (event: MediaQueryListEvent) => {
      compactViewport = event.matches;
      syncParticlePopulation();
    };

    resize();
    start();

    const reducedMotionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    const smallViewportQuery = window.matchMedia(SMALL_VIEWPORT_QUERY);

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", handleVisibility);
    reducedMotionQuery.addEventListener("change", handleMotionPreferenceChange);
    smallViewportQuery.addEventListener("change", handleViewportBudgetChange);

    return () => {
      stop();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibility);
      reducedMotionQuery.removeEventListener("change", handleMotionPreferenceChange);
      smallViewportQuery.removeEventListener("change", handleViewportBudgetChange);
    };
  }, []);

  return <canvas id="particleCanvas" ref={canvasRef} aria-hidden="true" />;
}
