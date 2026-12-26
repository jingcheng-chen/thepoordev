import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { schemas, stackSchema } from './lib/schema';

const from = (folder: string) => glob({ pattern: '*.yaml', base: `./data/${folder}` });

export const collections = {
  vps: defineCollection({ loader: from('vps'), schema: schemas.vps }),
  'ai-api': defineCollection({ loader: from('ai-api'), schema: schemas['ai-api'] }),
  'ai-subscriptions': defineCollection({ loader: from('ai-subscriptions'), schema: schemas['ai-subscriptions'] }),
  hosting: defineCollection({ loader: from('hosting'), schema: schemas.hosting }),
  databases: defineCollection({ loader: from('databases'), schema: schemas.databases }),
  storage: defineCollection({ loader: from('storage'), schema: schemas.storage }),
  auth: defineCollection({ loader: from('auth'), schema: schemas.auth }),
  email: defineCollection({ loader: from('email'), schema: schemas.email }),
  ci: defineCollection({ loader: from('ci'), schema: schemas.ci }),
  monitoring: defineCollection({ loader: from('monitoring'), schema: schemas.monitoring }),
  credits: defineCollection({ loader: from('credits'), schema: schemas.credits }),
  stacks: defineCollection({ loader: from('stacks'), schema: stackSchema }),
  domains: defineCollection({ loader: from('domains'), schema: schemas.domains }),
};
