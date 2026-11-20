// Pictures that the page's code refers to by file: the build hands back their address.
declare module '*.jpg' {
  const address: string;
  export default address;
}

declare module '*.mp3' {
  const address: string;
  export default address;
}

declare module '*.webp' {
  const address: string;
  export default address;
}
