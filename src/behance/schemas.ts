/**
 * The public data contract of this server. Tool outputs are validated against these schemas,
 * so they double as documentation: if a field is here, a tool can return it.
 * Every field Behance might omit is optional. Parsers never invent values.
 */
import * as z from 'zod'

export const ImageSchema = z.object({
  url: z.string().describe('Largest known rendition of the image'),
  width: z.number().optional(),
  height: z.number().optional(),
})

export const PersonSchema = z.object({
  id: z.number().optional(),
  username: z.string().optional(),
  displayName: z.string().optional(),
  url: z.string().optional(),
  location: z.string().optional(),
})

export const ModuleSchema = z.object({
  type: z.string().describe('image | mediacollection | text | embed | video | audio | other Behance module type'),
  id: z.number().optional(),
  caption: z.string().optional(),
  images: z.array(ImageSchema).optional().describe('One entry for an image module, several for a grid'),
  text: z.string().optional().describe('Plain text of a text module'),
  embedUrl: z.string().optional().describe('iframe source of an embed or video module'),
  videoUrls: z.array(z.string()).optional(),
})

export const ProjectSchema = z.object({
  id: z.number().optional(),
  name: z.string().optional(),
  url: z.string().optional(),
  description: z.string().optional(),
  publishedOn: z.string().optional().describe('ISO 8601 timestamp'),
  modifiedOn: z.string().optional().describe('ISO 8601 timestamp'),
  owners: z.array(PersonSchema),
  fields: z.array(z.string()).describe('Creative fields, e.g. Branding'),
  tags: z.array(z.string()),
  tools: z.array(z.string()).describe('Software or materials the creator listed'),
  stats: z.object({
    views: z.number().optional(),
    appreciations: z.number().optional(),
    comments: z.number().optional(),
  }),
  cover: ImageSchema.optional(),
  colors: z.array(z.string()).optional().describe('Dominant colours as #rrggbb'),
  license: z.string().optional().describe('Licence label chosen by the creator. Absent does not mean free to use.'),
  hasMatureContent: z.boolean().optional(),
  moduleCount: z.number().describe('Total modules in the project, before any truncation'),
  modules: z.array(ModuleSchema),
  modulesTruncated: z.boolean(),
  source: z.enum(['store_state', 'opengraph']).describe('Where the data came from. "opengraph" is a sparse fallback.'),
})

export const ProfileSchema = z.object({
  id: z.number().optional(),
  username: z.string().optional(),
  displayName: z.string().optional(),
  url: z.string().optional(),
  occupation: z.string().optional(),
  company: z.string().optional(),
  location: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  website: z.string().optional(),
  memberSince: z.string().optional().describe('ISO 8601 timestamp'),
  avatar: ImageSchema.optional(),
  bannerUrl: z.string().optional(),
  stats: z.object({
    followers: z.number().optional(),
    following: z.number().optional(),
    views: z.number().optional(),
    appreciations: z.number().optional(),
  }),
  availability: z
    .object({
      fullTime: z.boolean().optional(),
      freelance: z.boolean().optional(),
    })
    .optional(),
  source: z.enum(['store_state', 'opengraph']),
})

export type Image = z.infer<typeof ImageSchema>
export type Person = z.infer<typeof PersonSchema>
export type ProjectModule = z.infer<typeof ModuleSchema>
export type Project = z.infer<typeof ProjectSchema>
export type Profile = z.infer<typeof ProfileSchema>
