import Document, { Html, Head, Main, NextScript } from 'next/document';

export default class MyDocument extends Document {
  render() {
    return (
      <Html lang="en">
        <Head>
          {/* Add any custom meta tags or fonts here */}
        </Head>
        <body className="bg-[#0a0a0a] text-white">
          <Main />
          <NextScript />
        </body>
      </Html>
    );
  }
}
