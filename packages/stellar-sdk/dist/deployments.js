export const STELLAR_NETWORKS = {
    testnet: {
        passphrase: "Test SDF Network ; September 2015",
        rpcUrl: "https://soroban-testnet.stellar.org",
        horizonUrl: "https://horizon-testnet.stellar.org",
        explorerBase: "https://stellar.expert/explorer/testnet",
    },
    mainnet: {
        passphrase: "Public Global Stellar Network ; September 2015",
        rpcUrl: "https://mainnet.sorobanrpc.com",
        horizonUrl: "https://horizon.stellar.org",
        explorerBase: "https://stellar.expert/explorer/public",
    },
};
export const DEPLOYMENTS = {
    testnet: {
        giftVault: "CDG2MIJEGLAIS37FXNF3KSFIQYL4VN5AUVLRLXK47SHQTHVVILPKCBD4",
        landRegistry: "CBHV425VRJWABCVHM4WDGKGGXNCBGYUAXEUHIOJVA4SEUFO4HSWK57MC",
        usdcSac: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
        xlmSac: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
    },
    mainnet: {
        giftVault: "",
        landRegistry: "",
        usdcSac: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
        usdcIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    },
};
