/** Reads pixel size from an image asset id: `image-<id>-<width>x<height>-<ext>` */
export const parseImageDimensions = (ref: string) => {
	const match = /^image-.+-(\d+)x(\d+)-[a-z0-9]+$/i.exec(ref)
	if (!match) return null
	return { width: Number(match[1]), height: Number(match[2]) }
}
